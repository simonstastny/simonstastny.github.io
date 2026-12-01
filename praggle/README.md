# Praggle

Prague + puzzle: you get two random Prague districts and connect them through
as few neighbouring districts as you can, against the clock. A sibling of
[pragrep](../pragrep/), with the same look.

## Run

```bash
python3 serve.py
```

Then open http://localhost:8767/praggle/. The server serves the whole site,
because the street map comes from `../pragrep/data/streets.geojson`.

## How it plays

- **Katastrální území | Městské části** picks the districts: the 112
  cadastral areas (Vinohrady, Žižkov…) or the 57 city districts (Praha 1–22,
  Praha-Suchdol…). Changing it, or ↻, starts a new game. The choice is
  remembered in the browser.
- A game picks a random start and an end 3–6 borders away (3–5 for city
  districts) and shows how many districts a shortest route goes through. The
  clock starts right away and stops when the game ends.
- Type a district; suggestions match anywhere in a name, accents ignored
  (`vin` → Vinohrady, Vinoř, Veleslavín). ↑/↓ and Enter, or click, picks one.
- Each guess is coloured on the map, in the list and in the attempt bar by its
  **detour**: how many extra borders a route through it needs compared with a
  shortest route. Green 0 (on a shortest route), yellow 1, orange 2, red 3+.
  Colours are pastel fills with an outline in the full colour.
- The game is won as soon as the guesses link start to end without a gap.
  You have the shortest route's length + 5 attempts (`EXTRA_GUESSES` in
  `app.js`); run out and the game shows a shortest route.
- There are often several equally short routes. The hint and the routes shown
  after a game always take the one through the most of your guesses.
- **Nápověda / Hint** adds the first district not guessed yet on that route,
  so it's next to what is already connected to the start. It uses an attempt
  and costs +1.
- **Score**: `0` = a shortest route, guessed in order from the start; `+0` =
  a shortest route in another order; `+1`, `+2`… = each district beyond a
  shortest route, plus 1 per hint. The result also shows the time, the number
  of guesses and hints, your route, the extra districts and, if yours was
  longer, a shortest route.
- The logo (`assets/logo.webp`, Prague's skyline over a map with a dotted
  route between two pins) is as wide as the panel; the CS/EN switch sits on
  its top-right corner.
- CS/EN switch (shared with pragrep), dark mode, and a bottom-sheet layout on
  phones (suggestions open upwards there, above the keyboard).

## Links to a game

To practise a particular route or share a game, add the start and the end to
the address: `?from=Vinohrady&to=Smíchov&set=ku`.

- Names as the game shows them; accents and case don't matter (`zizkov`,
  `SMICHOV`). `set` is `ku` or `mc`; without it, the set you played last.
- Either end can be left out and is then random, the right number of borders
  away. An unknown name, or a start next to the end, also gets a random one,
  with a note under the guess box.
- The page takes these parameters out of the address as soon as it loads, so a
  reload or **Nová hra** gives a random game again. Other parameters and the
  `#…` part stay.

## Data

`data/ku.geojson` and `data/mc.geojson` are built from OpenStreetMap
(© OpenStreetMap contributors, ODbL) through the Overpass API:

```bash
python3 scripts/build_data.py   # needs osmium: brew install osmium-tool
```

One feature per district with its name, a point for its name on the map, and
`nb`, the indices of its neighbours. Two districts are neighbours when their
OSM boundaries share at least two nodes, i.e. a stretch of border (touching at
a corner doesn't count). The script reuses pragrep's `scripts/fetch_places.py`
helpers. Overpass is sometimes overloaded; the script then stops rather than
writing a partial file, so run it again later.
