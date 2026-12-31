# Trondheim port: notes for whoever continues

A 3D ship handling game in plain JavaScript and three.js r160. No build step, and it must keep working by opening `index.html` straight from disk. `README.md` says what each file does.

## The person's wishes so far
- Model places after the photographs they send (see `reference/`), and get sizes right: boats and houses in correct proportion.
- Use the simple low-poly trees that are everywhere in the game, never detailed ones.
- The game is called "Trondheim port" (it was "Harbour pilot" until December 2026; the folder is `trondheim-port` since then too; only the saved scores and choices in the browser keep the old name, so that nobody loses them). On the menu Explore comes first, then the missions. A mission's description names the ship or boat and fits on two lines; the weather only if there is room.
- The game is only about Trondheim. The practice harbour Haven and the port of Hamburg were taken out in December 2026; git history has them.
- Explain things in plain, friendly language, without technical words.

## Conventions
- Metres. x east, z south, y up. Water is y = 0, quays are y = 4. Heading `psi` is clockwise from north, in radians.
- `js/sim.js` holds physics, routes, obstacles and messages and never touches three.js, so it runs in Node. Everything that can be hit must be an obstacle there; what is drawn is separate. Change both.
- Trondheim comes from map data in `js/trondheim.js` (`Sim.decode` turns an outline into points). Hand-made places replace map buildings by number. In `nidaros.js` the numbers after 2201 are three lower than in the data file.
- `level(x, z)` in `nidaros.js` is the ground height that houses, cars and trees use; `lay(x, z)` is the height of the hills as drawn. Raised ground belongs in `level`.
- Colours, roofs and floors of houses by the water are in the tables of `shore.js`, by building number. `null` means it is drawn by hand or gone. The map ends at Ladekaia in the east and Bunker Oil in the west; the zones, roads and yards of those shores are in `Coast.SHORES`.
- `Rails.tidy` drops tracks that no longer exist and cuts the line at the Ila tunnel. The other line goes on past Lademoen to Lilleby (`FAR`), with a second track beside it that the map lacks.
- `Sim.MOUTH` is where the bottom of the Nidelva comes up. The person wants it deep for big ships right up to the first bridge, which is solid for them (`the first bridge` in the obstacles) but lifts for boats. Used by the map and for running aground; `Sim.CREEK` is the closed creek under Ladehammeren. Tracks and wires on a lifting bridge are built onto its leaves in `rails.js`.
- Rosenborgbassenget and Solsiden have files of their own; their houses are taken by the numbers of the data file. Jetties and boats are in `Sim.MARINA`, footbridges in `Sim.DOCKS`. Solsiden is for pedestrians: `Solsiden.noCars`.
- Pir I and Pir II are in `pirene.js`, also by the numbers of the data file. The stone wall out to the light is drawn there too, so `nidaros.js` skips it (`Pirene.spit`); the rocks round the piers are lines in `rubble` in `sim.js`.
- Ladehammerkaia, The King (`king` in `sim.js`) and the pier between Dora I and Dora II are in `kaia.js`; halls, doors and machines come from `Pirene.tools`. The scrap yard is newer than the map: its land is added at the top of `coast.js`, with the rounder head of the pier by the Nidelva. `works` in `kaia.js` is the mortar works on that head; the rocks on its river side stop where the Transittkaia berth begins.
- Nyhavna west (Dora I to Pirbrua) is in `transitt.js`: its streets are lines in `STREETS`, drawn with kerbs, and `even` levels the small humps of the map there. The Clarion hotel and its square are in `clarion.js`; the corners of the gold roof are the list `V`, the folds the list of triangles below it.
- The main roads of Brattøra are in `havnegata.js` (person's wish, 31 December 2026: realistic, joined to each other and to the bridges), after the street map, aerial pictures and street photographs: lines in `ROADS`, three roundabouts, ramps up to Pirbrua and Nidelv bru (deck at 5.2 m), and the dip where Havnegata goes under the railway (`dip`, with an opening cut in the ground, `HOLE`; its floor stays above the water). It takes the old lines out of `TRONDHEIM.roads` by number, `on(x, z, more)` keeps trees, cars and car parks off the asphalt, and `dress` paints lanes, cycle paths and railings on the two bridges, also on the leaves that lift. No bridge has a railing across the end of its road.
- The brewery quarter (Strandveikaia to Jarleveien) is in `dahls.js`, after four aerial pictures. The brewery has axes of its own: `at(u, v)` is u metres along Strandveien, v metres in from it. Everything is built as if it stood on the quay; `on(corners, f)` then sets it down on its own piece of the hill. `drape` lays ground exactly on the hill, `way` makes streets that never lean sideways; keep more than 2 cm between layers. The sauna rafts (`saunas`) and the orange barge (`barges`) are in `sim.js`.
- The west side of Pir I is a bank of rocks. The mission "Hurtigruten" brings MS Nordlys from the fjord to her own quay, Kystrutekai, on the east side of Pir I in the basin towards Pir II. So the one that lies moored there is away in that mission, and when you sail a big ship in Explore: `P.only` in `nidaros.js` (`[route, thing, false]` hides a thing in that mission, without `false` it shows only there).
- The coastal express at Pir I is MS Nordlys (1994) in `nordlys.js`, after photographs from Wikimedia Commons (category "Nordlys (ship, 1994)"). Everything is placed by `d`, metres from the tip of the bow, and `y` above the water; `half(d, y)` is half the width of the hull. The person wants her realistic and detailed. Her cargo door, ramp and gangway are part of the ship, on the port side by the quay. In Explore you can sail her yourself: `Nordlys.build(true)` has the doors shut, and her handling is `NORDLYS` in `sim.js`. `Sim.shipOf(s)` gives the numbers of whichever big ship is being sailed (`route.craft`, else the 200 m cargo ship); the docking display, the berth marking and the quay camera follow her size.
- Celebrity Apex (2020, 306 by 39 m) is in `apex.js`, after photographs from Wikimedia Commons, measured by `d` from the bow like Nordlys. The Magic Carpet (orange platform) is on starboard only. She is built the first time she is shown (`resetView`). Her handling is `APEX` in `sim.js`; `full` is extra power at full ahead only. She sails the routes `turist` (mission) and `roamapex` (Explore). Her outer ropes go to the two posts beside the Turistkai. She has no start at Pir II, Dora I or Dora II: she cannot get out of there.
- The outer end of Ila is in `ila.js`, after an aerial picture. Its raft, jetty and fishing boats are in `Sim.ILA`, because the tug can hit them. `F` and `K` there are two sets of axes along the two quays.
- Ladekaia is in `ladekaia.js`. The two narrow tips in the mouth of its little harbour are cut off at the top of `coast.js` so that the tug fits in.
- The oil rig is one solid block for ships (their masts would hit the deck), but only its legs, `Sim.RIG.legs`, for the tug. The map always shows the legs.
- The surfaces of MS Nordlys (steel plates, streaks, rust under the anchors, decks, glass) are `SKIN` in `nordlys.js`, drawn in metres on the ship, with no picture files. The colour of a part decides its surface (`OF`), so a new colour needs a line there. She is a well-kept ship: keep the wear light. `Mat.lit(mat, true, own)` is the way to give one model surfaces of its own without slowing the rest of the city.
- Roads never tilt from side to side, they only climb along their length (the person's wish). By the shore they are cut into the ground (`roads` in `Coast.SHORES`); everywhere else `hillroads.js` lays a level surface over the painted map roads wherever the ground leans, except on bridges, tracks and in the districts drawn by hand (`taken` in `nidaros.js`). `HillRoads.top(x, z)` is its height, for cars and lamps.
- Against flicker: `Builder.settle` in `models.js` moves the smaller of two pieces in the same plane 2.5 cm forward, but only within one Builder, so parts in different Builders need a gap of their own. `moveCamera` in `main.js` lets the picture begin further from the eye (`camera.near`) when nothing is close.
- `Pirene.tools` also has ground and streets that follow a slope (`ground`, `strip`, `disc`) when it is given `lay`.
- All parked cars come from `Models.cars` (1980s saloons and estates); only pure white parts take the paint.
- The painted ground is coarse (about 2 m a pixel), so streets and squares that are seen up close are drawn as geometry.
- To place things from an aerial photo: find three or four corners that are also in the map data, fit an affine transform from photo pixels to metres, check it with another corner, then read positions off the photo.
- Explore: the button is still the level with `route: 'tug'`, but it opens a screen (`#trip`). All choices are in `Sim.EXPLORE`; a place has a start for each boat that has room there, and no start means the button is off. `Sim.create(level, trip)` mixes them. The vessels sail the routes `tug`, `roamboat`, `roamship` (tanker) and `roambox` (container ship, same size and starts as the tanker); `route.roam` means nothing to win or lose.
- The Explore screen: vessels in two rows of three, no "Evening" (the person's wishes). The scene beside the choices follows vessel, hour and weather at once, never the place (`backdrop` in `main.js`); in a storm it lies further out, where the waves are big. First choices are container ship, noon, clear sky; what was picked last is kept under `harbour-pilot-trip-2`. "Choose on the map" opens `#tripMap`: `Chart.overview` prints the harbour, `ASIDE` in `main.js` says how far each name stands from its spot.
- Skies for exploring are the hour and the weather together, like `sunset+storm` (`skyOf` in `world.js`). In a storm `shoreMap` makes the waves die down near land, otherwise they would wash over the quays.
- Everything moored can be pushed (the person's wish: physically right, never any damage). An obstacle with `own` in `sim.js`, or given to `Sim.loose`, has a weight; `s.adrift` says where it is after a hit. `hold: 1` is for ships whose ropes pull them back. What is drawn must be tied to it: `Builder.tie(craft)` before and `tie()` after the parts in a shared mesh, or `Afloat.model(craft, object)`. `Sim.craftAt(x, z)` finds the craft.
- Pleasure boats: `Sim.beamOf` and `Sim.boatMass` give width and weight from the length; a mast is about 1.4 times the length. Keep them simple.
- Depths on the Trondheim map come from the real chart (`ISLE.deep` and `REMOTE` in `chart.js`). Only the river has made-up ones. The person wants few numbers far out.
- How the small boats turn is in `TUG` and `BOAT` in `sim.js`: `ring` is the radius of the circle with the helm hard over (so a slow boat turns slowly), `wash` the small kick from the propeller, `turn` the thrusters. The person found the old, quicker turning unrealistic.
- Other traffic follows `wayOf(f)` in `sim.js`: the corners of its `path` rounded, `astern` for backing away from the quay, `loop` for a wide turn at the far end. It gathers way and stops slowly, and turns on the spot only when it lies still. `main.js` tilts it with the water under bow, stern and sides.
- In `main.js`, `clock` runs with the ship (slower or faster with the time speed keys) and `wall` with the player's watch: use `wall` for messages and anything the player must read.

- Three missions have rules of their own (the third row on the menu, December 2026). `Leaving port` (route `leave`): `route.leave` is a spot on the fjord to reach instead of a berth. `Last boat` (route `lastboat`): `route.rough` takes comfort away while she lies side on to the waves, which roll south. `Heavy fog` (route `blind`): sky `midday+thick`, `route.horns` makes the other ships sound their horns and brings the camera closer. The fog in Explore is thinner, on purpose.
- The vessel is kept in the middle, up and down, of the space above the control panel (`middle` in `main.js`), at the person's wish; not in the bridge view.
- The outline of where she is heading (`Sim.predict`, drawn in `main.js` and `chart.js`) is there for every vessel, small boats too, in all four views, and "Course outline" on the control panel (key L) turns it on and off on the water and on the map (the person's wish). It is remembered in the browser.
- The control panel (`#console`) is made from two pictures the person supplied on 31 December 2026, one with the lamps off and one with them on. The pieces in `img/` were cut from those with the lettering painted out; all lettering is live text. Frames and keys are stretched with `border-image`, so they fit any size. A lit key is one that is on. The layout follows the pictures, with the horn added on the name plate. The figures are drawn by `digits` in `main.js`. On small screens view, speed and outline wait behind "View, speed" (`#extra`, `drawer`). On a computer (`dock`, 1160 px and wider) the panel is at the left and the map in the bottom right corner, equally high (`--map`) and right up to the edges of the screen, at the person's wish; narrower windows still have the map at the top right. The map there is 20% smaller than it once was (`--map`), at the person's wish.

## Checking
- `npm install` once (and `npx playwright install chromium`), only for the tools.
- `npm test` plays the ship missions with an autopilot (levels 0 to 4 and 8, the fog), plays `Leaving port` and `Last boat` in `test/missions.js`, and checks the tug, the Munkholmen boat, the pushing of moored boats and the starting places. All pass in this version.
- `node tools/camera.js out 0 "camx,y,z,lookx,y,z" ...` takes pictures from a free camera; they land in `tools/` as `out0.png`, `out1.png`... Level 0 is by day, 2 is a winter night. `"sim:x,z,psi,cam"` shows the player's own view.
- `node tools/reach.js bfs` lists which places the tug can reach. Only `river` (closed on purpose above Elgeseter bridge) and `Munkholmen` (the point is on land) should be false.
- `tools/shuttle.js`, `tools/menu.js` and `tools/chart.js` take pictures of the shuttle mission, the menu and the map.

## Known facts about the harbour as built
- The bridge opposite Ravnkloa has 5 m of air: the Munkholmen boat fits, the tug (8 m) does not and goes round by the river mouth or Skansen.
- Exploring has no goal. Lifting bridges open by themselves.
- Ravnkloa's square is low, and Munkegata passes 1.44 m above it.

## Ideas mentioned, not started
- More missions with the moored ships (`Sim.FLEET`: tanker at Bunker Oil, gravel ship at Fagervika).
- Remodel Svingbrua. Paint the river lighter where it is shallow.
- Zoom the map in again for docking after it was zoomed by hand.

## Online copy
The person also has a private artifact page on claude.ai called "Harbour pilot": https://claude.ai/artifact/MqVUGZmuaj62yDW6nHkNM3. It holds `index.html` and `js/`. Changes made here do not reach it by themselves.

## On the website
The page is served at simonstastny.cz/trondheim-port. `/analytics.js` (visitor counting) and `/credit.js` (the credit line at the foot of the menu) belong to the whole site; opened from disk they are simply missing, which does no harm. The link preview `og/trondheim-port.jpg` is made with `python3 og/build.py trondheim-port` from the picture `og/trondheim-port-scene.jpg`.

Menu screens: from 861 px wide the main menu keeps to the left half (`#menu>div` is `50vw`), Explore to `--panelw`, and `beside()` in `js/main.js` tells the camera how wide that is, so the ship fills the rest. Mission descriptions stay within two lines. 13px is the smallest text.

Loading screen: `#loading` in `index.html` covers the page until `loop` in `js/main.js` has drawn its fourth picture, or until a failure shows its message (`reveal()`). Building the harbour blocks the page for seconds, so only `transform` and `opacity` of whole HTML boxes may be animated there.

Messages (`#left`) stand bottom left on top of the control panel, on a see-through dark ground, so the view ahead stays clear; `--deck` is the height of the panel, kept by a `ResizeObserver`. On phones (`narrow`, `low`) they stay at the top.

After any change in `js/`, run `node tools/stamp.js`: it marks every script in `index.html` with its contents (`?v=…`), so a browser never mixes an old kept file with a new one (once, that hid the wake and the course outline). `node tools/stamp.js check` tells whether it is needed.

Snow: whatever rides the waves goes through `Mat.afloat(object)`, so its snow is fixed to its own decks and not to the height above the sea.

Buoys: `buoys()` in `js/sim.js` treats each as twelve tonnes on a chain (`BUOY`); `s.buoys` holds place, lean and dip, and `world.js` only draws them. `node test/buoys.js` runs every boat into one, and also checks the jetty, pier and swimming raft at Munkholmen.
