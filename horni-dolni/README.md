# Horní Dolní

A quiz on [czech grepublic](../czech-grepublic/)'s data. Each question offers
two to four name patterns (regular expressions), for example `^Horní ` vs.
`^Dolní `; you guess which one finds more Czech municipalities (or streets).
The map then shows every option's matches in its own colour and you score by
how many your pick found.

## Run

```bash
python3 serve.py
```

Then open http://localhost:8769/horni-dolni/. The server serves the whole
site, like the live one, so `/analytics.js`, `/credit.js` and czech
grepublic's data load, and it answers the HTTP range requests the map needs
to read `cz.pmtiles` (Python's built-in server doesn't).

## How it plays

- **Obce | Ulice** picks the question set: municipalities (42 questions) or
  streets (36). Changing it starts a new game; the choice is remembered in the
  browser.
- A game is 10 questions (`ROUNDS`) of the set, picked at random and in random
  order. Each question's options are shuffled too (as written, the first one
  was the right answer in 37 of 56 questions); colours and keys follow the
  order shown.
- Pick an option (click, or the keys 1–4). The counts roll up, a bar behind
  each option shows its matches against the best one, and the map colours
  every match: municipality areas with name tags, or streets with
  "name · municipality" tags. Hover the map for names.
- **Score**: the option with the most matches is worth 100 points (`MAX_POINTS`),
  the others `round(100 × matches / best)`. Tied best options all get 100. You get the
  points of the option you picked.
- **prozkoumat v czech grepublic ↗** opens the same comparison in czech
  grepublic.
- After the last question: the total out of 1000 (10 × 100), how many you
  got right, and every question with your pick.
- On a short window the "Jak hrát" box shrinks and scrolls, so the question
  and the next button always fit.
- CS/EN switch (shared with the other apps on the site), dark mode, and a
  bottom sheet on phones (the "Jak hrát" box goes away there after the first
  answer, to leave room for the map).

## Questions

`QUESTION_SETS` in `app.js` has two lists: `m` counts municipalities (obce),
`s` streets. A street is one name inside one municipality, as in czech
grepublic, so "Nádražní" in Kolín and in Beroun are two.

```js
m: [
  {
    options: ["Chlum", "Hora"],
    cs: ["Slovo chlum označuje zalesněný kopec nebo horu.", "Které z těchto slov se v názvech českých obcí vyskytuje častěji?"],
    en: ["Chlum is an old word for a wooded hill or mountain (hora).", "Which of the two words appears more often in names of Czech municipalities?"],
  },
],
```

- `options`: 2–4 patterns, each shown and drawn in its own colour (orange,
  cyan, green, purple). They are matched with czech grepublic's defaults:
  case and diacritics ignored.
- `cs`, `en`: `[intro, question]`. The intro says why the options go
  together (what the words mean, where the names come from); the question
  below it is in bold. A question without them falls back to "Kterých obcí /
  ulic je víc?".

## Data

Nothing of its own: `../czech-grepublic/data/index.json` (names to match) and
`../czech-grepublic/data/cz.pmtiles` (the map). See czech grepublic's README
to rebuild them.
