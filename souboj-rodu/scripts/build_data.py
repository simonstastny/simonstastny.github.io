# /// script
# requires-python = ">=3.10"
# dependencies = ["xlrd>=2"]
# ///
"""Counts the clans of data/questions.json into data/clans.json.

Usage:  uv run scripts/build_data.py FOLDER

FOLDER holds cetnost-prijmeni-obec.zip and cisloc.xls from
https://github.com/michalbcz/cetnost-jmen-a-prijmeni (see README.md).
Reads the five sheets in parallel; needs about 500 MB of temporary disk space.
"""

import json
import sys
import tempfile
import zipfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import xlrd

HERE = Path(__file__).resolve().parent.parent
ORP = HERE.parent / "okreska/data/orp.geojson"
PRAHA, ELSEWHERE, TOTAL = 14, 0, 3000  # column codes: Prague as a whole, no known area, the whole country

# Women's forms the rules in feminine() don't give (None: same as the man's).
# Women of the Krejčí clan are called Krejčí or Krejčová.
FEMININE = {"Krejčí": "Krejčová", "Osolsobě": None, "Pištěk": "Pištěková", "Skočdopole": "Skočdopolová",
            "Švec": "Švecová", "Tkadlec": "Tkadlecová"}


def feminine(name):
    """Women's form of a surname, e.g. Němec -> Němcová."""
    if name in FEMININE:
        return FEMININE[name]
    if name[-1] in "ůí":
        return None
    if name[-1] == "ý":
        return name[:-1] + "á"
    if name[-1] in "ao":
        return name[:-1] + "ová"
    if name.endswith("ěk"):  # Vaněk -> Vaňková
        return name[:-3] + {"n": "ň", "d": "ď", "t": "ť"}[name[-3]] + "ková"
    if name.endswith("něc"):
        return name[:-3] + "ňcová"
    if name.endswith("ek"):
        return name[:-2] + "ková"
    if name.endswith("ec"):
        return name[:-2] + "cová"
    if name in ("Pavel", "Kozel"):
        return name[:-2] + "lová"
    return name + "ová"


def read_sheet(job):
    path, index, wanted = job
    sheet = xlrd.open_workbook(path, on_demand=True).sheet_by_index(index)
    codes = [int(c) for c in sheet.row_values(0)[1:]]
    rows = {}
    for r in range(1, sheet.nrows):
        name = str(sheet.cell_value(r, 0)).strip()
        if name in wanted:
            rows[name] = {c: int(v or 0) for c, v in zip(codes, sheet.row_values(r)[1:])}
    return rows


def main(folder):
    clans = {}
    for q in json.loads((HERE / "data/questions.json").read_text()):
        for name in q["options"]:
            clans[name] = feminine(name)
    wanted = {n.upper() for pair in clans.items() for n in pair if n} | {"SOUČET"}

    with tempfile.TemporaryDirectory() as tmp:
        xls = Path(tmp) / "obec.xls"
        with zipfile.ZipFile(folder / "cetnost-prijmeni-obec.zip") as z, z.open(z.infolist()[0]) as src, open(xls, "wb") as dst:
            while chunk := src.read(1 << 22):
                dst.write(chunk)
        rows = {}
        with ProcessPoolExecutor(5) as pool:
            for part in pool.map(read_sheet, [(str(xls), i, wanted) for i in range(5)]):
                rows.update(part)

    # The map's districts (ORP) in okreska's order, matched to the ministry's area codes by name.
    codes = {}
    sheet = xlrd.open_workbook(folder / "cisloc.xls").sheet_by_name("povob")
    for r in range(4, sheet.nrows):
        code, name = sheet.row_values(r)
        if code != "" and int(code) > PRAHA and int(code) != TOTAL:
            codes[name.replace("»", "ť")] = int(code)
    codes["Praha"] = PRAHA
    order = [codes[f["properties"]["name"]] for f in json.loads(ORP.read_text())["features"]]
    assert len(set(order)) == len(order)

    out = {}
    for name, fem in clans.items():
        men = rows.get(name.upper(), {})
        women = rows.get(fem.upper(), {}) if fem else {}
        m, w = men.get(TOTAL, 0), women.get(TOTAL, 0)
        both = lambda code: men.get(code, 0) + women.get(code, 0)
        assert m and (w or not fem), f"{name}: no data ({m} + {fem} {w})"
        if fem and not 0.75 < w / m < 1.3:
            print(f"check {name} {m} / {fem} {w}")
        areas = [both(c) for c in order]
        assert sum(areas) + both(ELSEWHERE) == m + w, name
        out[name] = {"f": fem, "n": m + w, "orp": areas}
    people = [rows["SOUČET"][c] for c in order]
    target = HERE / "data/clans.json"
    target.write_text(json.dumps({"people": people, "clans": out}, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(out)} clans, {len(order)} districts, {sum(people)} people, {target.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
