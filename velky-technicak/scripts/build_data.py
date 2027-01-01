# /// script
# requires-python = ">=3.10"
# dependencies = ["duckdb>=1.1"]
# ///
"""Counts the options of data/questions.json into data/vehicles.json.

Usage:  uv run scripts/build_data.py RSV_vypis_vozidel_YYYYMMDD.csv [CACHE.parquet]

The CSV is the Ministry of Transport's open data (see README.md), about 17 GB.
Reading it takes a few minutes, so the needed columns (no VIN, no document
numbers) are kept in CACHE.parquet, if given, and reused on the next run.
Keep both files out of the repo: only totals belong here.
"""

import csv
import json
import re
import sys
import tempfile
from itertools import combinations
from pathlib import Path

import duckdb

HERE = Path(__file__).resolve().parent.parent
FIRST_YEAR = 1930   # the charts start here; older and impossible dates count in the totals only
CLEAR_WIN = 0.92    # the runner-up may have at most this share of the winner
NO_YEAR = 0.12      # at most this share of an option may lack a usable year (often typed as 1900-01-01)
OVERLAP = 0.001     # at most this share of an option may belong to another one too (contradictory records)
IN_USE = "PROVOZOVANÉ"
STATUSES = {IN_USE, "ZÁNIK", "VÝVOZ", "VYŘAZENO Z PROVOZU"}

COLUMNS = {
    "Status": "st", "Tovární značka": "make_raw", "Obchodní označení": "model_raw", "Typ": "typ_raw",
    "Druh vozidla": "kind_raw", "Druh vozidla 2. ř.": "body_raw", "Kategorie vozidla": "cat", "Barva": "colour_raw",
    "Palivo": "fuel_raw", "Datum 1. registrace": "d1", "Datum 1. registrace v ČR": "d2", "Účel vozidla": "purpose",
    "Zdvihový objem [cm³]": "ccm_raw", "Počet míst celkem / k sezení / k stání": "seats_raw",
}

# Makes are typed in many ways (VW, trabant, "ZKL ZETOR", "JAWA 350"): name -> pattern of how
# the upper-cased text starts. The first match wins; everything else stays as written.
MAKES = {
    "VOLKSWAGEN": "VW|VOLKSWAGEN", "CITROËN": "CITRO[EË]N", "LADA": "LADA|VAZ", "ŠKODA": "[ŠS]KODA",
    "VOLHA": "(GAZ[ ,/-]*)?VOL[HG]A", "MOSKVIČ": "MOSKVI[ČC]", "ZETOR": "(ZKL |ZTS |AGROZET )?ZETOR",
    "ČZ": "[ČC]Z", "HARLEY-DAVIDSON": "HARLEY", "LAND ROVER": "LAND ?ROVER", "ŽUK": "[ŽZ]UK",
    "BABETTA": "BABETT?A", "ALFA ROMEO": "ALFA", "BENTLEY": "BENTLEY", "HOMEMADE": ".*VLASTN[ÍI] (VÝROB|KONSTR).*",
    "PRAGA": "PRAGA", "OMODA/JAECOO": "OMODA|JAECOO",
} | {m: re.escape(m) for m in (
    "TRABANT TESLA WARTBURG FORD RENAULT PEUGEOT HYUNDAI TOYOTA OPEL HONDA FIAT AUDI DACIA KIA SUZUKI VOLVO SEAT "
    "YAMAHA MAZDA SIMSON TATRA AVIA LIAZ VELOREX FERRARI LAMBORGHINI MASERATI PORSCHE BARKAS OLTCIT ZASTAVA DAEWOO "
    "JAWA BMW MERCEDES SAAB JAGUAR MINI JEEP SUBARU SSANGYONG MG BYD LANCIA KTM KAWASAKI DUCATI TRIUMPH MANET "
    "STADION PIAGGIO VESPA MAN SCANIA DAF IVECO IRISBUS SOR KAROSA SOLARIS AGADOS").split()}

COLOURS = {  # key -> (Czech, English, the registry's words before the hyphen; metallic and shades are merged)
    "gray": ("šedá a stříbrná", "grey and silver", "ŠEDÁ|STŘÍBRNÁ"), "white": ("bílá", "white", "BÍLÁ"),
    "blue": ("modrá", "blue", "MODRÁ"), "black": ("černá", "black", "ČERNÁ"), "red": ("červená", "red", "ČERVENÁ"),
    "green": ("zelená", "green", "ZELENÁ"), "brown": ("hnědá", "brown", "HNĚDÁ"), "yellow": ("žlutá", "yellow", "ŽLUTÁ"),
    "orange": ("oranžová", "orange", "ORANŽOVÁ"), "purple": ("fialová", "purple", "FIALOVÁ"),
}

# The electric flag misses half of the electric cars, so fuels come from the fuel column.
FUELS = {
    "petrol": ("benzin", "petrol"), "diesel": ("nafta", "diesel"), "lpg": ("LPG", "LPG"), "cng": ("CNG", "CNG"),
    "electric": ("elektřina", "electric"), "hybrid": ("hybrid", "hybrid"),
}
FUEL_SQL = """case when fuel_raw = 'EL' then 'electric'
    when regexp_matches(fuel_raw, '(^|[+/ ])EL($|[+/ ])') then 'hybrid'
    when fuel_raw like '%LPG%' then 'lpg'
    when regexp_matches(fuel_raw, 'CNG|^NG|\\+ NG|^ZP') then 'cng'
    when regexp_matches(fuel_raw, 'NM') then 'diesel'
    when regexp_matches(fuel_raw, '^BA|^BENZ') then 'petrol' end"""

ITEMS = {}  # key -> (Czech label, English label, condition, first year, last year or None)


def item(key, cs, en, sql, span=None):
    assert key not in ITEMS, key
    ITEMS[key] = (cs, en, sql, span)


def make(names, group, suffix=""):
    for key, label in names.items():
        name = {"Citroën": "CITROËN", "Škoda": "ŠKODA", "Omoda a Jaecoo": "OMODA/JAECOO"}.get(label, label.upper())
        item(key + suffix, label, label.replace(" a ", " and "), f"make = '{name}' and {group}")


def model(key, label, maker, pattern, group="car", extra="true", en=None):
    item(key, label, en or label, f"make = '{maker}' and {group} and regexp_matches(model, '{pattern}') and {extra}")


# ---- cars by make
make({m.lower().replace(" ", "").replace("-", "").replace("č", "c").replace("ë", "e").replace("š", "s"): m for m in (
    "Trabant", "Tesla", "Wartburg", "Moskvič", "Lada", "Volha", "Ford", "Hyundai", "Peugeot", "Toyota", "Kia", "Suzuki",
    "BMW", "Audi", "Porsche", "Renault", "Citroën", "Dacia", "Fiat", "Alfa Romeo", "Lancia", "Ferrari", "Lamborghini",
    "Maserati", "Bentley", "Volvo", "Saab", "Jaguar", "Land Rover", "Mini", "Oltcit", "Zastava", "Daewoo", "Jeep",
    "Subaru", "SsangYong", "MG", "BYD", "Škoda")}, "car")
make({"omoda": "Omoda a Jaecoo"}, "car")
item("others", "všechny ostatní značky", "all other makes", "car and make <> 'ŠKODA'")

# ---- Škoda models
for key, label, pattern, extra in (
    ("octavia", "Octavia", "^OCTAVIA", "y >= 1996"), ("fabia", "Fabia", "^FABIA", "true"), ("superb", "Superb", "^SUPERB", "y >= 2001"),
    ("scala", "Scala", "^SCALA", "true"), ("kodiaq", "Kodiaq", "^KODIA", "true"), ("yeti", "Yeti", "^YETI", "true"),
    ("karoq", "Karoq", "^KAROQ", "true"), ("enyaq", "Enyaq", "^ENYAQ", "true"), ("citigo", "Citigo", "^CITIGO", "true"),
    ("roomster", "Roomster", "^ROOMSTER", "true"), ("kamiq", "Kamiq", "^KAMIQ", "true"), ("rapid", "Rapid", "^RAPID", "y >= 2012"),
    ("felicia", "Felicia", "^FELICIA", "y >= 1994"),
    ("s1000mb", "1000 MB", "^(1000|1100) ?MB", "true"), ("s100", "100 a 110", "^(100|110)( |L|R|$)", "true"),
    ("s120", "120", "^120( |L|$)", "true"), ("s105", "105", "^105( |L|S|$)", "true"), ("s130", "130", "^130( |L|$)", "true"),
    ("s742", "105, 120, 125 a 130", "^(105|120|125|130)( |L|S|$)", "true"),
    ("s440", "440 Spartak", "^440", "true"), ("popular", "Popular", "^POPULAR", "true"),
):
    model(key, "Škoda " + label, "ŠKODA", pattern, extra=extra, en="Škoda " + label.replace(" a ", " and "))
model("octavia1", "Octavia (před 1980)", "ŠKODA", "^OCTAVIA", extra="y < 1980", en="Octavia (before 1980)")
model("felicia1", "Felicia (před 1980)", "ŠKODA", "^FELICIA", extra="y < 1980", en="Felicia (before 1980)")
item("forman", "Škoda Forman", "Škoda Forman", "make = 'ŠKODA' and car and (typ like '%FORMAN%' or model like '%FORMAN%')")
item("favorit", "Škoda Favorit", "Škoda Favorit", "make = 'ŠKODA' and car and not (typ like '%FORMAN%' or model like '%FORMAN%') and "
     "(typ like '%FAVORIT%' or model like '%FAVORIT%')")
item("s110r", "Škoda 110 R", "Škoda 110 R", "make = 'ŠKODA' and car and (regexp_matches(typ, '110 ?R( |$)') or model like '110 R%')")
item("garde", "Škoda Garde", "Škoda Garde", "make = 'ŠKODA' and car and (typ like '%GARDE%' or model like '%GARDE%')")
item("s1203", "Škoda 1203", "Škoda 1203", "make = 'ŠKODA' and model like '1203%'")
make({"barkasall": "Barkas", "zuk": "Žuk"}, "true")

# ---- models of other makes
for args in (
    ("golf", "VW Golf", "VOLKSWAGEN", "^GOLF"), ("passat", "VW Passat", "VOLKSWAGEN", "^PASSAT"), ("polo", "VW Polo", "VOLKSWAGEN", "^POLO"),
    ("focus", "Ford Focus", "FORD", "^FOCUS"), ("mondeo", "Ford Mondeo", "FORD", "^MONDEO"), ("fiesta", "Ford Fiesta", "FORD", "^FIESTA"),
    ("clio", "Renault Clio", "RENAULT", "^CLIO"), ("thalia", "Renault Thalia", "RENAULT", "^THALIA"), ("twingo", "Renault Twingo", "RENAULT", "^TWINGO"),
    ("camaro", "Chevrolet Camaro", "CHEVROLET", "^CAMARO"), ("corvette", "Chevrolet Corvette", "CHEVROLET", "CORVETTE"),
    ("mx5", "Mazda MX-5", "MAZDA", "MX-? ?5"), ("audi_tt", "Audi TT", "AUDI", "^TT"), ("z4", "BMW Z4", "BMW", "Z4"),
    ("berlingo", "Citroën Berlingo", "CITROËN", "^BERLINGO"), ("kangoo", "Renault Kangoo", "RENAULT", "^KANGOO"), ("dokker", "Dacia Dokker", "DACIA", "^DOKKER"),
    ("i30", "Hyundai i30", "HYUNDAI", "^I ?30"), ("ceed", "Kia Ceed", "KIA", "CEE.?D"),
    ("duster", "Dacia Duster", "DACIA", "^DUSTER"), ("sandero", "Dacia Sandero", "DACIA", "^SANDERO"), ("logan", "Dacia Logan", "DACIA", "^LOGAN"),
    ("corolla", "Toyota Corolla", "TOYOTA", "^COROLLA"), ("rav4", "Toyota RAV4", "TOYOTA", "RAV ?4"), ("prius", "Toyota Prius", "TOYOTA", "PRIUS"),
    ("p206", "Peugeot 206", "PEUGEOT", "^206"), ("p207", "Peugeot 207", "PEUGEOT", "^207"), ("p208", "Peugeot 208", "PEUGEOT", "^208"),
    ("newbeetle", "New Beetle", "VOLKSWAGEN", "BEETLE"),
    ("multipla", "Fiat Multipla", "FIAT", "MULTIPLA"), ("modely", "Tesla Model Y", "TESLA", "MODEL *Y"), ("i3", "BMW i3", "BMW", "^(I )?I3"),
):
    model(*args)
model("mustang", "Ford Mustang", "FORD", "^MUSTANG", extra="model not like '%MACH%'")
model("fiat125", "Fiat 125", "FIAT", "^125"), model("fiat126", "Fiat 126", "FIAT", "^126")
model("fiat500", "Fiat 500 (od 2007)", "FIAT", "^500($|[^LX])", extra="y >= 2007", en="Fiat 500 (since 2007)")
model("beetle", "VW Brouk", "VOLKSWAGEN", "^(1/|10/)?(11|12|13|15)($|/| /)|^(1200|1300|1302|1303|1500)($| )|BROUK|K[ÄA]FER", extra="y < 1981", en="VW Beetle (the old one)")
model("vaz2101", "VAZ 2101", "LADA", "2101($|[^0-9])"), model("vaz2103", "VAZ 2103", "LADA", "2103($|[^0-9])")
model("niva", "Lada Niva", "LADA", "NIVA|2121|4X4")
for key, maker, label in (("skoda_el", "ŠKODA", "Škoda"), ("bmw_el", "BMW", "BMW"), ("vw_el", "VOLKSWAGEN", "Volkswagen")):
    item(key, label + " na elektřinu", "electric " + label, f"make = '{maker}' and car and fuel = 'electric'")

# ---- motorbikes
make({"jawa": "Jawa", "honda": "Honda", "cz": "ČZ", "yamaha": "Yamaha", "ktm": "KTM", "suzuki": "Suzuki", "kawasaki": "Kawasaki",
      "harley": "Harley-Davidson", "ducati": "Ducati", "triumph": "Triumph", "simson": "Simson", "velorex": "Velorex",
      "manet": "Manet", "stadion": "Stadion"}, "bike", "_m")
item("babetta", "Babetta", "Babetta", "bike and make in ('BABETTA', 'JAWA', 'MANET') and (make = 'BABETTA' or model like '%BABET%' or typ like '%BABET%')")
item("vespa", "Vespa", "Vespa", "bike and (make = 'VESPA' or make = 'PIAGGIO' and model like '%VESPA%')")
J = "make = 'JAWA' and bike and regexp_matches(typ || ' ' || model, '{}')"
item("pionyr", "Jawa 50 (Pionýr a spol.)", "Jawa 50 (Pionýr and co.)", J.format(r"(^|[^0-9])50[-/ ](05|20|21|23|55)|PION"))
# The type and the trade name sometimes disagree (type 20, name Mustang): the type, read first, wins.
JT = "make = 'JAWA' and bike and regexp_extract(typ || ' ' || model, '{}', 1) {}"
SMALL = r"(?:^|[^0-9])50[-/ ](20|21|23|05|55[015])(?:$|[^0-9])"
item("j20", "Jawa 50 typ 20", "Jawa 50 type 20", JT.format(SMALL, "= '20'"))
item("j23", "Jawa 50 Mustang", "Jawa 50 Mustang", JT.format(SMALL, "= '23'"))
item("j555", "Jawa 50 typ 555", "Jawa 50 type 555", JT.format(SMALL, "= '555'"))
BIG = r"(250/353|350/354|350/634|PÉRÁK)"
item("kyvacka", "Jawa kývačka (typy 353 a 354)", "Jawa “kývačka” (types 353 and 354)", JT.format(BIG, "in ('250/353', '350/354')"))
item("j634", "Jawa 350 typ 634", "Jawa 350 type 634", JT.format(BIG, "= '350/634'"))
item("perak", "Jawa Pérák", "Jawa Pérák", JT.format(BIG, "= 'PÉRÁK'"))
item("scooters", "skútry", "scooters", "bike and (kind ilike '%skútr%' or body like '%SKÚTR%')")
item("quads", "čtyřkolky", "quad bikes", "not (kind ilike '%skútr%' or body like '%SKÚTR%') and (body like '%ČTYŘKOLKA%' or kind = 'ČTYŘKOLKA')")

# ---- tractors, lorries, buses, trailers and oddities
item("zetor", "Zetor", "Zetor", "make = 'ZETOR' and tractor"), item("deere", "John Deere", "John Deere", "make like 'JOHN DEERE%' and tractor")
item("newholland", "New Holland", "New Holland", "make like 'NEW HOLLAND%' and tractor")
for n in ("25", "3011", "5211"):
    item("z" + n, "Zetor " + n, "Zetor " + n, f"make = 'ZETOR' and tractor and regexp_matches(typ, 'ZETOR {n}($|[^0-9])')")
make({"tatra": "Tatra", "avia": "Avia", "liaz": "Liaz", "praga": "Praga", "man": "MAN", "scania": "Scania", "daf": "DAF"}, "truck", "_t")
model("t603", "Tatra 603", "TATRA", "603"), model("t613", "Tatra 613", "TATRA", "613"), model("t57", "Tatra 57", "TATRA", "^57")
make({"sor": "SOR", "karosa": "Karosa", "solaris": "Solaris"}, "bus", "_b")
item("iveco_b", "Iveco a Irisbus", "Iveco and Irisbus", "bus and make in ('IVECO', 'IRISBUS')")
item("motorhomes", "obytná auta", "motorhomes", "(body like '%OBYTNÝ%AUTO%' or kind = 'Osobní automobil-obytný')")
item("caravans", "obytné přívěsy", "caravans", "trailer and (body like '%OBYTNÝ%' and body like '%PŘÍVĚS%' or kind ilike 'přívěs%obytný')")
item("homemade", "přívěsy vlastní výroby", "home-made trailers", "trailer and make = 'HOMEMADE'")
item("agados", "přívěsy Agados", "Agados trailers", "trailer and make = 'AGADOS'")
item("bikes", "motorky", "motorbikes", "bike"), item("vans", "dodávky a užitková auta do 3,5 tuny", "vans and pickups up to 3.5 tonnes", "van"), item("trucks", "nákladní auta nad 3,5 tuny", "lorries over 3.5 tonnes", "truck")
item("combines", "kombajny", "combine harvesters", "regexp_matches(body, 'MLÁTIČK|KOMBAJN')")
item("fire", "hasičská auta", "fire engines", "body like '%POŽÁR%'"), item("snow", "sněžná vozidla", "snow vehicles", "kind = 'SNĚŽNÉ VOZIDLO'")
item("ambulances", "sanitky", "ambulances", "(body like '%SANIT%' or kind ilike '%sanitní')")
item("hearses", "pohřební vozy", "hearses", "body like '%POHŘEB%'"), item("cranes", "jeřáby", "mobile cranes", "(body like '%JEŘÁB%' or kind ilike '%autojeřáb%')")
item("taxis", "taxíky", "taxis", "purpose = 'Taxi'"), item("bluelight", "vozidla s majákem", "emergency vehicles", "purpose = 'Vozidlo s předností práva v jízdě'")
model("taxi_octavia", "Octavia jako taxík", "ŠKODA", "^OCTAVIA", extra="purpose = 'Taxi'", en="Octavia taxis")
model("taxi_superb", "Superb jako taxík", "ŠKODA", "^SUPERB", extra="purpose = 'Taxi'", en="Superb taxis")
item("taxi_tesla", "Tesla jako taxík", "Tesla taxis", "make = 'TESLA' and car and purpose = 'Taxi'")

# ---- bodies, engines, seats, origin
item("estate", "kombi", "estates", "car and regexp_matches(body, 'KOMBI|^AC$')"), item("hatch", "hatchbacky", "hatchbacks", "car and regexp_matches(body, 'HATCH|^AB$')")
item("saloon", "sedany", "saloons", "car and regexp_matches(body, 'SEDAN|^AA$')")
item("cabrio", "kabriolety a roadstery", "convertibles and roadsters", "car and regexp_matches(body, 'KABRIO|ROADSTER|^AE$')"), item("coupe", "kupé", "coupés", "car and regexp_matches(body, 'KUPÉ|^AD$')")
item("seats2", "dvoumístná auta", "two-seaters", "car and seats = 2"), item("seats7", "sedmimístná auta", "seven-seaters", "car and seats = 7")
item("small", "motory do 1 litru", "engines under 1 litre", "car and ccm > 0 and ccm < 1000"), item("large", "motory od 3 litrů", "engines of 3 litres and more", "car and ccm >= 3000")
item("bornhere", "poprvé registrovaná v Česku", "first registered in Czechia", "car and d1 = d2")
item("imported", "dovezená ojetá", "imported used", "car and d2 > d1")

# ---- years of first registration
for a, b in ((2009, 2009), (2012, 2012), (2017, 2017), (2020, 2020), (2021, 2021), (2024, 2024), (2025, 2025)):
    item(f"y{a}", f"rok {a}", str(a), f"car and y = {a}", (a, b))
for a, cs in ((1960, "šedesátá léta"), (1970, "sedmdesátá léta"), (1980, "osmdesátá léta"), (1990, "devadesátá léta")):
    item(f"d{a}", cs, f"the {a}s", f"car and y between {a} and {a + 9}", (a, a + 9))
for a, cs in ((1960, "šedesátá léta"), (1980, "osmdesátá léta"), (2000, "léta 2000–2009")):
    item(f"m{a}", "motorky: " + cs, f"motorbikes: {a}–{a + 9}", f"bike and y between {a} and {a + 9}", (a, a + 9))

# ---- what is no longer in use: the only options that aren't IN_USE
item("trabant_gone", "zanikl", "scrapped", "make = 'TRABANT' and st = 'ZÁNIK'")
item("trabant_here", "je v provozu", "still registered", f"make = 'TRABANT' and st = '{IN_USE}'")
item("trabant_abroad", "odjel do ciziny", "exported", "make = 'TRABANT' and st = 'VÝVOZ'")
for key, label in (("ford", "Ford"), ("hyundai", "Hyundai"), ("seat", "Seat")):
    item(key + "_out", "vyvezené: " + label, "exported: " + label, f"make = '{label.upper()}' and car and st = 'VÝVOZ'")
for key, label in (("oltcit", "Oltcit"), ("moskvic", "Moskvič"), ("daewoo", "Daewoo")):
    item(key + "_gone", "zaniklé: " + label, "scrapped: " + label, f"make = '{label.upper()}' and car and st = 'ZÁNIK'")

BASES = {"cars": "car", "bikes": "bike"}  # everything a "share" or "curve" chart is measured against
ITEMS["cars"] = ("auta", "cars", "car", None)
ITEMS["taxi"] = ("taxíky", "taxis", "purpose = 'Taxi'", None)


def lookup(key):
    """An option: a key of ITEMS, or 'key:colour' / 'key:fuel' for part of one."""
    base, _, part = key.partition(":")
    cs, en, sql, span = ITEMS[base]
    if part in COLOURS:
        return (*COLOURS[part][:2], f"({sql}) and colour = '{part}'", None)
    if part:
        return (*FUELS[part], f"({sql}) and fuel = '{part}'", None)
    return cs, en, sql, span


def read_csv(source, parquet):
    """Streams the ministry's CSV (quoted fields hold commas and line breaks) into a small Parquet file."""
    csv.field_size_limit(1 << 24)
    rows, seen = 0, {}
    slim = parquet.with_suffix(".tmp.csv")
    with open(source, encoding="utf-8-sig", newline="") as src, open(slim, "w", encoding="utf-8", newline="") as dst:
        reader, writer = csv.reader(src), csv.writer(dst)
        header = next(reader)
        index = [header.index(c) for c in COLUMNS]
        writer.writerow(COLUMNS.values())
        for row in reader:
            assert len(row) == len(header), f"row {rows + 2}: {len(row)} columns, not {len(header)}"
            rows += 1
            seen[row[index[0]]] = seen.get(row[index[0]], 0) + 1
            writer.writerow([row[i].strip() for i in index])
    assert set(seen) == STATUSES, f"unknown statuses: {seen}"
    db = duckdb.connect()
    db.execute(f"copy (select * from read_csv('{slim}', header=true, all_varchar=true, quote='\"', escape='\"', max_line_size=20000000)) "
               f"to '{parquet}' (format parquet)")
    slim.unlink()
    got = dict(db.execute(f"select st, count(*) from '{parquet}' group by 1").fetchall())
    assert got == seen, f"rows lost on the way: {seen} -> {got}"
    print(f"read {rows} rows: {seen}")


def load(parquet):
    db = duckdb.connect()
    makes = " ".join(f"when regexp_matches(m, '^({p})($|[^A-ZÁ-Ž])') then '{name}'" for name, p in MAKES.items())
    colours = " ".join(f"when regexp_matches(split_part(colour_raw, '-', 1), '^({p})$') then '{k}'" for k, (_, _, p) in COLOURS.items())
    blank = ", ".join(f"coalesce({c}, '') {c}" for c in COLUMNS.values())
    db.execute(f"""create table v as
      with raw as (select {blank} from '{parquet}'),
           tidy as (select *, regexp_replace(upper(trim(make_raw, ' .')), '\\s+', ' ', 'g') m from raw)
      select st, case {makes} else m end make, upper(trim(model_raw)) model, upper(typ_raw) typ, kind_raw kind, upper(body_raw) body,
        case {colours} when colour_raw in ('', 'NEZJIŠTĚNO') then 'unknown' else 'other' end colour, {FUEL_SQL} fuel, purpose, d1, d2,
        coalesce(try_cast(left(d1, 4) as int), 0) y, try_cast(ccm_raw as double) ccm, try_cast(split_part(seats_raw, '/', 1) as int) seats,
        (cat like 'M1%' or kind_raw ilike 'osobní automobil%') car,
        (regexp_matches(cat, '^L[0-9A-E]') or kind_raw ilike 'motocykl%') bike,
        regexp_matches(cat, '^(O[0-9T]|R|S[0-9])') trailer, cat like 'N1%' van, regexp_matches(cat, '^N[23]') truck,
        regexp_matches(cat, '^M[23]') bus, kind_raw ilike 'traktor%' tractor
      from tidy""")
    return db


def main(source, cache=None):
    date = re.search(r"(20\d\d)(\d\d)(\d\d)", source.name)
    assert date, "keep the ministry's file name: the data's date is in it"
    date = "-".join(date.groups())
    last = int(date[:4])
    with tempfile.TemporaryDirectory() as tmp:
        parquet = cache or Path(tmp) / "slim.parquet"
        if not parquet.exists():
            read_csv(source, parquet)
        db = load(parquet)

    one = lambda sql: db.execute(sql).fetchone()[0]
    everything, in_use = one("select count(*) from v"), one(f"select count(*) from v where st = '{IN_USE}'")
    where = lambda sql: sql if "st = " in sql else f"({sql}) and st = '{IN_USE}'"

    def by_year(cond):
        got = dict(db.execute(f"select y, count(*) from v where {cond} group by 1").fetchall())
        return sum(got.values()), [got.get(y, 0) for y in range(FIRST_YEAR, last + 1)]

    questions = json.loads((HERE / "data/questions.json").read_text())
    out, problems, seen = {}, [], {}
    for key in dict.fromkeys(k for q in questions for k in q["options"]):
        cs, en, sql, span = lookup(key)
        n, years = by_year(where(sql))
        assert n == one(f"select count(*) from v where {where(sql)}")
        if n - sum(years) > NO_YEAR * n:
            problems.append(f"{key}: {n - sum(years)} of {n} have no usable year")
        colours = db.execute(f"select colour, count(*) c from v where {where(sql)} group by 1 order by c desc, 1").fetchall()
        assert sum(c for _, c in colours) == n
        out[key] = {"cs": cs, "en": en, "n": n, "y": years}
        if span:
            out[key]["span"] = span
        if ":" not in key:
            out[key]["c"] = dict(colours)

    for q in questions:
        name, opts = " / ".join(q["options"]), q["options"]
        counts = sorted((out[k]["n"] for k in opts), reverse=True)
        if not 2 <= len(opts) <= 4:
            problems.append(f"{name}: {len(opts)} options")
        if not counts[-1]:
            problems.append(f"{name}: an option is empty")
        if counts[1] > CLEAR_WIN * counts[0]:
            problems.append(f"{name}: no clear winner {counts}")
        for lang in ("cs", "en"):
            labels = (lang, frozenset(out[k][lang] for k in opts))
            if labels in seen:
                problems.append(f"{name}: same options as {seen[labels]}")
            seen[labels] = name
            if not q[lang] or len(q["ask"][lang]) < 5:
                problems.append(f"{name}: no {lang} text")
        for a, b in combinations(opts, 2):
            both = one(f"select count(*) from v where ({where(lookup(a)[2])}) and ({where(lookup(b)[2])})")
            if both > OVERLAP * min(out[a]["n"], out[b]["n"]):
                problems.append(f"{name}: {both} vehicles are both {a} and {b}")
        print(f"{counts[1] / counts[0]:5.2f}  " + "  ".join(f"{k} {out[k]['n']}" for k in opts))

    bases = {k: by_year(where(sql))[1] for k, sql in BASES.items()}
    if problems:
        sys.exit("\n".join(["", "PROBLEMS"] + problems))
    colours = {k: {"cs": cs, "en": en} for k, (cs, en, _) in COLOURS.items()}
    data = {"date": date, "from": FIRST_YEAR, "total": in_use, "colours": colours, "bases": bases, "items": out}
    target = HERE / "data/vehicles.json"
    target.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(questions)} questions, {len(out)} options, {in_use} of {everything} vehicles in use, {target.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None)
