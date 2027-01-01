# Velký techničák

A quiz on the Czech vehicle registry, a sibling of
[Souboj rodů](../souboj-rodu/) and [Horní Dolní](../horni-dolni/). Each question
offers two to four options, for example Trabant or Tesla; you guess which has
more vehicles. A chart then shows which years they come from. "Velký techničák"
is the everyday name of the Czech vehicle registration document.

## Run

Any static server run from the root of the site works:

```bash
python3 -m http.server 8732
```

Then open http://localhost:8732/velky-technicak/.

## How it plays

- A game is 10 questions (`ROUNDS` in `app.js`), picked at random, each with
  its options shuffled. Pick with a click or the keys 1–4.
- **Score**: the biggest option is worth 100 points (`MAX_POINTS`), the others
  `round(100 × vehicles / biggest)`.
- **Chart**, by year of first registration; there are three kinds:
  - most questions: vehicles per year, one line per option;
  - colours and fuels of all cars: each option's share of that year's cars;
  - questions about years: all cars (or motorbikes), with the options' years
    filled in.
- After the answer, clicking an option shows it alone, rescaled, with a bar of
  its most common colours; clicking again goes back. Hover, tap or use the
  arrow keys for one year's numbers. *Tabulka* shows them all as a table.
- CS/EN switch (shared with the other apps on the site), dark mode, and a
  bottom sheet on phones.

## Questions

`data/questions.json` has 93 questions: `options` (2–4 keys), an intro in `cs`
and `en`, the question itself in `ask`, and `base` (`cars` or `bikes`) when the
chart compares with all of them. The keys are defined in `ITEMS` in
`scripts/build_data.py`; `key:colour` and `key:fuel` count a part of one
(`trabant:white`, `superb:diesel`). After a change, rebuild the data.

## Data

Source: Czech Ministry of Transport, [Data o vozidlech](https://dataovozidlech.cz/),
main data set *Vozidla – technické údaje*, as of **1 December 2026**
(`RSV_vypis_vozidel_20261201.csv`: 19,515,364 vehicles, 10,915,723 of them in
use). `data/vehicles.json` holds only totals: no VINs, document numbers or
owners.

Terms of use: the data set's [record for the national open data
catalogue](https://dataovozidlech.cz/nkod/vypisvozidel) says it contains no
copyrighted works, is not a database protected by copyright or by the special
database right, and contains no personal data. So there is no licence to
follow; the game credits the ministry and gives the data date anyway.

To rebuild, download the CSV (about 17 GB, keep its name and keep it out of the
repo) and run the script. The second argument is an optional cache of the
needed columns, which makes the next run take half a minute:

```bash
curl -OJ https://download.dataovozidlech.cz/vypiszregistru/vypisvozidel
uv run scripts/build_data.py RSV_vypis_vozidel_YYYYMMDD.csv cache.parquet
```

### Counting rules

- **Registered** means status `PROVOZOVANÉ`. It is a status on paper: many of
  these vehicles surely no longer run. Only the questions about scrapped
  (`ZÁNIK`) and exported (`VÝVOZ`) vehicles use another one.
- The registry leaves out historic, sports and diplomatic vehicles.
- **Year** is the year of first registration anywhere, not of manufacture: the
  latter is blank for 40% of the vehicles in use, and equals the former in 98%
  of the rest. Dates typed as 1900-01-01 and the like count in the totals but
  not in the charts. The last year is not complete.
- **Cars** are category M1 or kind *osobní automobil*; **motorbikes** category
  L, so mopeds, scooters, three-wheelers and many quads too; **vans** N1;
  **lorries** N2 and N3.
- **Makes** are merged by the start of the text (`MAKES`): VW and Volkswagen,
  VAZ and Lada, "ZKL ZETOR" and Zetor. Jawa includes the ones typed
  "JAWA ČZ".
- **Models** are matched by trade name, sometimes by type. Vehicles with
  neither are missing from model questions, but not from questions on makes.
- **Colours** ignore shades and metallics. Grey and silver are one colour.
- **Fuel** comes from the fuel column. The registry's own "fully electric" flag
  is set for only about half of the electric cars.

The script stops if a row has the wrong number of columns, a status is unknown,
rows get lost, a question has no clear winner (the runner-up may have at most
92% of the winner), two questions share the same options, or one vehicle
belongs to two options of a question (up to 0.1% is tolerated: contradictory
records).
