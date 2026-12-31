# Souboj rodů

"Clan battle": a quiz on Czech surnames, a sibling of
[Horní Dolní](../horni-dolni/). Each question offers two to four surnames, for
example Novák, Nový and Novotný; you guess which clan has the most people. The
map then shows which clan leads in each district.

## Run

Any static server run from the root of the site works:

```bash
python3 -m http.server 8732
```

Then open http://localhost:8732/souboj-rodu/.

## How it plays

- A game is 10 questions (`ROUNDS` in `app.js`), picked at random, each with
  its options shuffled. Pick with a click or the keys 1–4.
- **Score**, as in Horní Dolní: the biggest clan is worth 100 points
  (`MAX_POINTS`), the others `round(100 × people / biggest)`.
- **Map**: each district (ORP, and Prague as a whole) has the colour of the
  clan with the most people there, stronger the bigger its lead; a draw stays
  empty. Clicking a clan after the answer shows it alone, by its share of each
  district's inhabitants; clicking again goes back. Hover or tap for counts.
- CS/EN switch (shared with the other apps on the site), dark mode, and a
  bottom sheet on phones.

## Questions

`data/questions.json`: `options` (2–4 surnames, men's form) and an intro in
`cs` and `en`. After adding a surname, rebuild the data.

## Data

`data/clans.json` holds, for every surname asked about, its women's form, its
people in total and per district. District shapes come from
`../okreska/data/orp.geojson`; the counts are in the same order.

The source is the Ministry of the Interior's surname counts by area from
January 2017. The ministry stopped publishing them after 2017; the original
files are archived at https://github.com/michalbcz/cetnost-jmen-a-prijmeni
(no licence stated). To rebuild, download `cetnost-prijmeni-obec.zip` and
`cisloc.xls` from there into a folder and run:

```bash
uv run scripts/build_data.py FOLDER
```

- A clan is the men's and women's form together. `feminine()` in the script
  derives the women's form; irregular ones are in `FEMININE`. The script
  prints a "check" line when men and women differ a lot, which usually means a
  wrong or shared women's form. Krejčí is a known one: women are called Krejčí
  or Krejčová, and some of the latter belong to the rarer Krejča.
- The archive's `zcpr.zip` (September 2017) isn't used: it adds up to 16.8
  million people, more than live in the country. The file used here adds up
  to 10.27 million.
