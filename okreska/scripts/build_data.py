#!/usr/bin/env python3
"""Download Czech districts from OpenStreetMap and write the game data for
Okreska. Two sets, each one file:

  data/okresy.geojson – the 76 okresy (OSM admin_level 5, "okres Kolín")
  data/orp.geojson    – the 205 správní obvody obcí s rozšířenou působností
                        (admin_level 6, "SO ORP Kolín")

Both plus Prague as a whole (not an okres nor an ORP, but in the middle of
them): 77 and 206 features. Properties:
  name    – its name without the prefix ("Kolín", "Praha-východ", "Praha")
  lx, ly  – where its name goes on the map (inside it)
  nb      – indices (in the same file) of the districts it borders

Two districts border each other when their boundaries share at least two OSM
nodes, i.e. a stretch of border; touching at a single corner doesn't count.

The outlines are simplified per OSM way, before the polygons are assembled.
Neighbouring districts share their border ways, so a shared border is
simplified once and both sides keep matching: no gaps or overlaps between them.

Finding the districts: the okresy by walking the "subarea" members down from
Czechia's relation through the regions and kraje (OSM API); the ORPs aren't
anyone's subareas, so their ids come from Overpass (a small tags-only query,
retried on a few mirrors, as Overpass is often overloaded). Then each district
and Prague is downloaded with all its ways and nodes from the OSM API
(/relation/<id>/full), one request each. The merged download is kept in the
temp folder; --cached reuses it instead of downloading again.

Usage:  python3 scripts/build_data.py [okresy] [orp] [--cached]   (default: both)

Needs osmium to assemble the polygons (brew install osmium-tool).
"""

import json
import subprocess
import sys
import time
import urllib.parse
import urllib.request
import tempfile
import xml.etree.ElementTree as ET
from collections import defaultdict
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Same label point helper praggle and pragrep use.
sys.path.insert(0, str(ROOT.parent / "pragrep" / "scripts"))
from fetch_places import label_point  # noqa: E402

API = "https://api.openstreetmap.org/api/0.6"
CZECHIA_REL = "51684"      # Česko
PRAGUE_REL = "435514"      # Hlavní město Praha (admin_level 4, border_type=city)
SIMPLIFY = 0.002           # degrees, 150–220 m: about a pixel at the closest zoom (9–10)
OVERPASS = [
    "https://z.overpass-api.de/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
    "https://overpass-api.de/api/interpreter",
]

# admin_level and name prefix of each set, how many there are (+ Prague).
# Prague's obvody are admin_level 5 and its správní obvody 6 too; the name
# prefixes leave them out.
SETS = {
    "okresy": {"level": "5", "prefix": "okres ", "expected": 76},
    "orp": {"level": "6", "prefix": "SO ORP ", "expected": 205},
}


def api(path: str) -> ET.Element:
    req = urllib.request.Request(f"{API}/{path}", headers={"User-Agent": "okreska-build/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        return ET.fromstring(resp.read())


def okres_ids() -> list:
    """Walk the subarea members down from Czechia to its okresy."""
    found, todo = [], [CZECHIA_REL]
    while todo:
        r = api(f"relation/{todo.pop()}").find("relation")
        tags = {t.get("k"): t.get("v") for t in r.iter("tag")}
        if tags.get("admin_level") == "5":
            if tags.get("name", "").startswith("okres "):
                found.append(r.get("id"))
            continue
        todo += [m.get("ref") for m in r.iter("member") if m.get("type") == "relation" and m.get("role") == "subarea"]
    return found


def orp_ids() -> list:
    """ORP relation ids from Overpass (tags only, within Czechia's bounding box)."""
    query = ('[out:json][timeout:120];rel["boundary"="administrative"]["admin_level"="6"]'
             '["name"~"^SO ORP "](48.55,12.09,51.06,18.86);out tags;')
    body = urllib.parse.urlencode({"data": query}).encode()
    for attempt in range(6):
        for url in OVERPASS:
            try:
                req = urllib.request.Request(url, data=body, headers={"User-Agent": "okreska-build/1.0"})
                with urllib.request.urlopen(req, timeout=180) as resp:
                    els = json.loads(resp.read())["elements"]
                if els:
                    return [str(e["id"]) for e in els]
            except Exception as e:  # noqa: BLE001 - try the next mirror
                print(f"  {url}: {e}", file=sys.stderr)
        time.sleep(10)
    raise SystemExit("Overpass didn't answer; try again later.")


def download(key: str) -> bytes:
    """A set's districts and Prague with their ways and nodes, merged into one OSM file."""
    ids = okres_ids() if key == "okresy" else orp_ids()
    print(f"{len(ids)} {key} found, downloading them and Prague ...", file=sys.stderr)
    seen, out = set(), ET.Element("osm", version="0.6")
    for k, rid in enumerate(ids + [PRAGUE_REL], 1):
        for el in api(f"relation/{rid}/full"):
            key = (el.tag, el.get("id"))
            if el.tag in ("node", "way", "relation") and key not in seen:
                seen.add(key)
                out.append(el)
        if k % 10 == 0:
            print(f"  {k} / {len(ids) + 1}", file=sys.stderr)
    return ET.tostring(out, encoding="utf-8")


def neighbours(root: ET.Element) -> dict:
    """Relation id -> set of bordering relation ids (>= 2 shared nodes)."""
    way_nodes = {w.get("id"): [nd.get("ref") for nd in w.iter("nd")] for w in root.iter("way")}
    node_rels = defaultdict(set)
    for r in root.iter("relation"):
        for m in r.iter("member"):
            if m.get("type") == "way" and m.get("role") in ("outer", "inner", ""):
                for n in way_nodes.get(m.get("ref"), []):
                    node_rels[n].add(r.get("id"))
    shared = defaultdict(int)
    for rels in node_rels.values():
        for a, b in combinations(sorted(rels), 2):
            shared[(a, b)] += 1
    nb = defaultdict(set)
    for (a, b), c in shared.items():
        if c >= 2:
            nb[a].add(b)
            nb[b].add(a)
    return nb


def dp_keep(pts: list, tol: float) -> list:
    """Douglas–Peucker on an open line; indices of the points to keep."""
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        (x0, y0), (x1, y1) = pts[a], pts[b]
        dx, dy = x1 - x0, y1 - y0
        L = (dx * dx + dy * dy) ** 0.5
        best, idx = -1.0, -1
        for i in range(a + 1, b):
            x, y = pts[i]
            d = abs(dy * (x - x0) - dx * (y - y0)) / L if L else ((x - x0) ** 2 + (y - y0) ** 2) ** 0.5
            if d > best:
                best, idx = d, i
        if best > tol:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [i for i, k in enumerate(keep) if k]


def crosses(p1, p2, p3, p4) -> bool:
    """Do segments p1–p2 and p3–p4 cross (properly, not just touch)?"""
    d = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    d1, d2, d3, d4 = d(p3, p4, p1), d(p3, p4, p2), d(p1, p2, p3), d(p1, p2, p4)
    return 0 not in (d1, d2, d3, d4) and (d1 > 0) != (d2 > 0) and (d3 > 0) != (d4 > 0)


def simplify_ways(root: ET.Element, tol: float) -> None:
    """Drop way nodes in place. Nodes where ways meet or cross (used by more
    than one way, or a way's end) are kept, and each stretch between two of
    them is simplified on its own, so the ways still join where they did.
    Where simplified lines would cross, each segment involved gets back the
    original node farthest from it, round after round until nothing crosses
    (osmium can't build a polygon whose border crosses itself)."""
    xy = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in root.iter("node")}
    ways = list(root.iter("way"))
    refs = [[nd.get("ref") for nd in w.iter("nd")] for w in ways]
    uses = defaultdict(int)
    for rs in refs:
        for r in set(rs):
            uses[r] += 1
        uses[rs[0]] += 2
        uses[rs[-1]] += 2
    keep = []
    for rs in refs:
        fixed = [i for i, r in enumerate(rs) if uses[r] > 1 or i in (0, len(rs) - 1)]
        if rs[0] == rs[-1] and len(fixed) <= 3:
            # A closed way on its own (an island): keep its far point too.
            far = max(range(len(rs)), key=lambda i: (xy[rs[i]][0] - xy[rs[0]][0]) ** 2
                      + (xy[rs[i]][1] - xy[rs[0]][1]) ** 2)
            fixed = sorted(set(fixed) | {far})
        k = set(fixed)
        for a, b in zip(fixed, fixed[1:]):
            k |= {a + i for i in dp_keep([xy[r] for r in rs[a:b + 1]], tol)}
        keep.append(k)

    def farthest(rs, a, b):
        (x0, y0), (x1, y1) = xy[rs[a]], xy[rs[b]]
        dx, dy = x1 - x0, y1 - y0
        return max(range(a + 1, b), key=lambda i: abs(dy * (xy[rs[i]][0] - x0) - dx * (xy[rs[i]][1] - y0)))

    cell = 0.05
    for _ in range(100):
        # Segments of the simplified ways in a grid, then look for crossings.
        segs, grid = [], defaultdict(list)
        for w, (rs, k) in enumerate(zip(refs, keep)):
            idx = sorted(k)
            for a, b in zip(idx, idx[1:]):
                (x0, y0), (x1, y1) = xy[rs[a]], xy[rs[b]]
                n = len(segs)
                segs.append((w, a, b, rs[a], rs[b], (x0, y0), (x1, y1)))
                for gx in range(int(min(x0, x1) // cell), int(max(x0, x1) // cell) + 1):
                    for gy in range(int(min(y0, y1) // cell), int(max(y0, y1) // cell) + 1):
                        grid[gx, gy].append(n)
        bad = set()
        for members in grid.values():
            for i, m in enumerate(members):
                s1 = segs[m]
                for o in members[i + 1:]:
                    s2 = segs[o]
                    if {s1[3], s1[4]} & {s2[3], s2[4]}:
                        continue
                    if crosses(s1[5], s1[6], s2[5], s2[6]):
                        bad |= {m, o}
        fixable = [m for m in bad if segs[m][2] - segs[m][1] > 1]
        if not fixable:  # nothing crosses, or only original segments do
            break
        for m in fixable:
            w, a, b = segs[m][:3]
            keep[w].add(farthest(refs[w], a, b))
    else:
        raise SystemExit("simplified borders still cross after 100 rounds")

    for w, k in zip(ways, keep):
        for i, nd in enumerate(w.findall("nd")):
            if i not in k:
                w.remove(nd)


def polygons(osm_xml: bytes) -> list:
    with tempfile.TemporaryDirectory() as tmp:
        src, srt, dst = (Path(tmp) / n for n in ("a.osm", "a-sorted.osm", "a.geojson"))
        src.write_bytes(osm_xml)
        subprocess.run(["osmium", "sort", str(src), "-o", str(srt), "--overwrite"], check=True)
        subprocess.run(["osmium", "export", str(srt), "-o", str(dst), "-f", "geojson",
                        "--geometry-types=polygon", "-a", "type,id", "--overwrite"], check=True)
        return [f for f in json.loads(dst.read_text(encoding="utf-8"))["features"]
                if f["properties"].get("@type") == "relation"]


def build(key: str, cached: bool) -> None:
    cfg = SETS[key]
    cache = Path(tempfile.gettempdir()) / f"okreska-{key}.osm"
    if cached:
        osm_xml = cache.read_bytes()
    else:
        osm_xml = download(key)
        cache.write_bytes(osm_xml)
        print(f"Download saved to {cache}", file=sys.stderr)
    root = ET.fromstring(osm_xml)
    nb = neighbours(root)
    simplify_ways(root, SIMPLIFY)
    # The download also holds a few other relations (subareas, ...).
    feats = [f for f in polygons(ET.tostring(root))
             if str(f["properties"]["@id"]) == PRAGUE_REL
             or (f["properties"].get("admin_level") == cfg["level"]
                 and f["properties"].get("name", "").startswith(cfg["prefix"]))]
    if len(feats) != cfg["expected"] + 1:
        raise SystemExit(f"{key}: {len(feats)} polygons, expected {cfg['expected'] + 1}: "
                         "a relation may be broken in OSM right now (osmium says which above).")

    def name(f):
        n = f["properties"]["name"]
        return "Praha" if str(f["properties"]["@id"]) == PRAGUE_REL else n.removeprefix(cfg["prefix"])

    feats.sort(key=name)
    index = {str(f["properties"]["@id"]): i for i, f in enumerate(feats)}
    out = []
    for f in feats:
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        polys = [[[[round(x, 4), round(y, 4)] for x, y in r] for r in poly] for poly in polys]
        lx, ly = label_point(polys)
        rid = str(f["properties"]["@id"])
        out.append({
            "type": "Feature",
            "properties": {"name": name(f), "lx": lx, "ly": ly,
                           "nb": sorted(index[n] for n in nb[rid] if n in index)},
            "geometry": {"type": "MultiPolygon", "coordinates": polys},
        })
    lonely = [f["properties"]["name"] for f in out if not f["properties"]["nb"]]
    if lonely:
        raise SystemExit(f"{key}: districts without neighbours: {lonely}")
    path = ROOT / "data" / f"{key}.geojson"
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        json.dump({"type": "FeatureCollection", "features": out}, fh, ensure_ascii=False, separators=(",", ":"))
    deg = sum(len(x["properties"]["nb"]) for x in out) / len(out)
    print(f"Wrote {path} — {len(out)} districts, {deg:.1f} neighbours on average, "
          f"{path.stat().st_size / 1e3:.0f} kB", file=sys.stderr)


def main() -> None:
    args = sys.argv[1:]
    cached = "--cached" in args
    keys = [a for a in args if a != "--cached"] or list(SETS)
    for key in keys:
        if key not in SETS:
            raise SystemExit(f"unknown set {key!r}; choose from {', '.join(SETS)}")
        build(key, cached)


if __name__ == "__main__":
    main()
