# Okreska

Okres + -ka: you get two random Czech districts (okresy, or the smaller ORPs)
and connect them through as few neighbouring districts as you can, against the
clock. A sibling
of [praggle](../praggle/), with the same game and look, on the map of the
whole country.

## Run

```bash
python3 serve.py
```

Then open http://localhost:8768/okreska/. The server serves the whole site,
like the live one, so the shared `/analytics.js` and `/credit.js` load.

## How it plays

- **Okresy | ORP** picks the districts: the 76 okresy, or the 205 správní
  obvody obcí s rozšířenou působností (ORP; hovering the toggle shows the full
  name). Both plus Prague as a whole (neither an okres nor an ORP, but without
  it the map would have a hole in the middle): 77 or 206 districts. Each set
  is loaded the first time it is chosen. Changing it, or ↻ **Nová hra**,
  starts a new game; the choice is remembered in the browser. The texts name
  the districts of the set in play ("okres", "ORP").
- A game picks a random start and an end 3–7 borders away for okresy, 4–8
  for ORPs (`PAIR_STEPS` in `app.js`; the farthest two districts are 11 and
  19 apart) and shows how many districts a shortest route goes through. The
  map zooms in to at most level 9 for okresy, 10 for ORPs (`MAX_ZOOM`). The clock starts right away and
  stops when the game ends.
- Type a district; suggestions match anywhere in a name, accents ignored
  (`bud` → České Budějovice). ↑/↓ and Enter, or click, picks one.
- Each guess is coloured on the map, in the list and in the attempt bar by its
  **detour**: how many extra borders a route through it needs compared with a
  shortest route. Green 0 (on a shortest route), yellow for any detour (the
  list says how far).
- The game is won as soon as the guesses link start to end without a gap.
  You have the shortest route's length + 5 attempts (`EXTRA_GUESSES`); run
  out and the game shows a shortest route.
- There are often several equally short routes. The hint and the routes shown
  after a game always take the one through the most of your guesses (with
  Slaný guessed, Liberec → Kralovice goes through Roudnice and Slaný, not
  Lovosice and Louny).
- **Nápověda / Hint** adds the first district not guessed yet on that route,
  so it's next to what is already connected to the start. It uses an attempt
  and costs +1.
- **Score**: `0` = a shortest route, guessed in order from the start; `+0` =
  a shortest route in another order; `+1`, `+2`… = each district beyond a
  shortest route, plus 1 per hint.
- The logo (`assets/logo.webp`: the outline of Czechia as a patchwork of
  green districts with a cathedral and a TV tower, and a dotted route between
  two coral pins) is 90% as wide as the panel (198 px on phones) and its
  bottom edge tucks just under it; the CS/EN switch sits on its top-right
  corner.
- CS/EN switch (shared with pragrep, czech grepublic and praggle), dark mode,
  and a bottom-sheet layout on phones (suggestions open upwards there, above
  the keyboard).

## Links to a game

To practise a particular route or share a game, add the start and the end to
the address: `?from=Liberec&to=Kralovice&set=orp`.

- Names as the game shows them; accents and case don't matter (`ceska lipa`,
  `PRAHA-VYCHOD`). `set` is `okresy` or `orp`; without it, the set you played
  last.
- Either end can be left out and is then random, the right number of borders
  away. An unknown name, or a start next to the end, also gets a random one,
  with a note under the guess box.
- The page takes these parameters out of the address as soon as it loads, so a
  reload or **Nová hra** gives a random game again. Other parameters and the
  `#…` part stay.

## Data

`data/okresy.geojson` and `data/orp.geojson` are built from OpenStreetMap
(© OpenStreetMap contributors, ODbL):

```bash
python3 scripts/build_data.py   # needs osmium: brew install osmium-tool
```

`python3 scripts/build_data.py orp` builds one set only; `--cached` reuses
the last download (kept in the temp folder) instead of downloading again.

One feature per district with its name (without "okres " / "SO ORP "), a point for its
name on the map, and `nb`, the indices of its neighbours. Two districts are
neighbours when their OSM boundaries share at least two nodes, i.e. a stretch
of border (touching at a corner doesn't count).

The okresy are found by walking the `subarea` members from Czechia's relation
down through the kraje (OSM API). The ORPs (OSM admin_level 6, "SO ORP …")
aren't anyone's subarea, so their ids come from a small tags-only Overpass
query, retried on a few mirrors. Then each district and Prague is downloaded
from the OSM API with `/relation/<id>/full` (Overpass, which praggle uses, is
often too busy for a country-wide geometry query).
The borders are simplified per OSM way before the polygons are assembled, so
neighbours share exactly the same simplified border; wherever a simplified
border would cross itself, original nodes are put back until it doesn't.
