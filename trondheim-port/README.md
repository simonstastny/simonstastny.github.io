# Trondheim port

A 3D ship handling game in the real harbour of Trondheim, in plain JavaScript and three.js. There is no build step: open `index.html` in a browser (three.js and the fonts load from a CDN).

- `js/sim.js`: ship physics, collisions, levels, docking rules, score. `LEVELS`, `ROUTES` (track, berth, traffic, tide and radio messages of each passage) and `TIME_SCALE` are the values to tune.
- `js/materials.js`: surface textures (concrete, steel, cladding...) and pools of light from floodlights.
- `js/models.js`: ships, tug, passenger boats, buoys, lorries, cars, containers.
- `js/nordlys.js`: MS Nordlys, the coastal express at Pir I, after photographs, with her own painted steel, decks and glass. You sail her in the mission "Hurtigruten" and from the Explore screen; then her doors are shut and the quay is empty.
- `js/apex.js`: the cruise ship Celebrity Apex, after photographs. You sail her in the mission "Turistkai" and from the Explore screen.
- `js/world.js`: sky, water, weather, lights.
- `js/trondheim.js`: outlines of the real Trondheim (shores, buildings, roads, rails), generated from map data, with terrain heights, 18,000 buildings, bridges, woods and trees.
- `js/nidaros.js`: builds Trondheim in 3D from that data, with the cathedral, wharves, Munkholmen with its rocky spit, and other landmarks made by hand.
- `js/brattora.js`, `js/stasjon.js`, `js/lade.js`: parts of Trondheim made from photographs: the low bridge and the fast boat terminal, the central station and its square, and the shore under Ladehammeren.
- `js/coast.js`: the two natural shores, from the oil platform to Ladekaia in the east and from Ila to Bunker Oil in the west: beaches, stones, rocks, cliffs, quays and level roads. The first half has no graphics and tells `sim.js` what can be hit.
- `js/shore.js`: how the houses along the water look (colour, roof, floors), read off aerial pictures one by one; the silos, the gravel quay, the tank farm and Bunker Oil; the moored ships and the oil rig.
- `js/rosenborg.js`: Rosenborgbassenget, the marina and the flats round it. Its jetties and boats are in `Sim.MARINA`.
- `js/solsiden.js`: Solsiden, the old shipyard: brick halls, flats, Dokkparken, the crane, and where no cars may stand. The footbridges are in `Sim.DOCKS`.
- `js/pirene.js`: Pir I and Pir II on Brattøra: halls, offices, yards, roads, buses, lorries and containers, the building materials yard, and the stone wall out to the light. The rocks round Pir II are in `rubble` in `sim.js`.
- `js/transitt.js`: Nyhavna west, between Dora I, the railway and Pirbrua: streets, roundabouts, steel halls, Trondheimsterminalen, both bunkers, brick houses, offices, car park, trees along the river and two pontoons.
- `js/dahls.js`: the brewery quarter by the inner basin: E.C. Dahls brewery, the old warehouses and sauna rafts on Strandveikaia, Glasspaper, the solar hall, the big yard with its stage and tent, and the workshops and offices across Stiklestadveien.
- `js/havnegata.js`: the main roads of Brattøra: Havnegata with its three roundabouts, the ramps to Pirbrua and Nidelv bru, the dip under the railway, the traffic, and lanes and railings on the two bridges.
- `js/clarion.js`: the Clarion hotel with its gold roof, the congress hall, the square, the white office by the canal, the stone houses across the street and the pale blue pool building.
- `js/afloat.js`: draws the sailing and motor boats, and moves every moored boat that has been hit.
- `js/ila.js`: the outer end of Ila: the blue hall and the dark halls behind it, the old silo tower, the yard, and the fish landing with its jetty and boats.
- `js/ladekaia.js`: Ladekaia on the northern tip: the café, the dark hall, the little harbour with the rusty crane, the light and the wood on the slope.
- `js/hillroads.js`: the roads on the hills all over town, level from side to side, with a bank or a wall below them.
- `js/kaia.js`: Ladehammerkaia with its warehouses and The King, the restaurant ship; the mortar works, stone bays and trees at the head of the pier by the Nidelva; and the pier between Dora I and Dora II with the scrap yard, the red hall and the salt store. The filled-in land of the yard is added at the top of `coast.js`.
- `js/rails.js`: the railway from the tunnel at Ila to Lademoen station.
- `js/munkholmen.js`: the fortress islet, from photographs: walls, tower, houses, trees, pier.
- `js/nyhavna.js`: the pier between Dora I and Dora II, the Turistkai and the breakwater light in Trondheim.
- `img/`: frames, keys, glass windows and rudder scale of the control panel.
- `js/chart.js`: the map, drawn like a paper nautical chart. Depths round Munkholmen are traced from the Norwegian chart; the rest are invented. The ship runs aground inside the 10 m line of that shoal; other depths have no effect.
- `js/audio.js`: synthesised sound.
- `js/main.js`: input, cameras, instruments, main loop.

`node test/autopilot.js` plays every level with an autopilot and fails if one cannot be won. `node test/push.js` checks that boats that are hit move as they should, and every starting place on the Explore screen. `node test/nordlys.js` checks how MS Nordlys handles, and `node test/apex.js` does the same for Celebrity Apex. `node test/missions.js` plays "Leaving port" and "Last boat", both carefully and carelessly. `node test/tug.js` checks the free trip by tug: her handling, the shores and every lifting bridge. It also checks the boat to Munkholmen, and plays the shuttle mission from Ravnkloa to the island.

Map data: © OpenStreetMap contributors, Overture Maps Foundation (release 2026-12-16), under the Open Database Licence (ODbL). Berths, moored ships, traffic, tide and the small sheds and back-street houses are made up. Many building heights, and the colours, are estimates. Terrain: AWS Terrain Tiles, with data from Kartverket and others. Not for navigation.
