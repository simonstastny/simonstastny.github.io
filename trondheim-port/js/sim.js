/* Trondheim port: simulation. No rendering here, so it also runs in Node (see test/).
 *
 * Units are metres, seconds and radians. x points east, z points south.
 * Heading `psi` is clockwise from north, so forward = (sin psi, -cos psi).
 * Body speeds: u = ahead, v = towards starboard, r = turning to starboard. */
(function (root) {
  'use strict';
  const PI = Math.PI, clamp = (a, lo, hi) => Math.max(lo, Math.min(hi, a));

  const KN = 1.944;                 // m/s -> knots
  const TIME_SCALE = 2.5;           // ship time runs faster than the clock, so a passage takes minutes
  const SHIP = { L: 200, B: 30 };
  const HULL = [[-15, -100], [15, -100], [15, 55], [9, 82], [0, 100], [-9, 82], [-15, 55]]; // [starboard, forward]
  /* The tug, when you drive her yourself: quick, and she can turn on the spot. */
  const SMALL = 0.66;                                                  // the model's cabin door is 3 m high at full size; at this scale it is 2 m, like the doors ashore, and she is 18.5 m long
  const BOAT = { launch: true, scale: 1, L: 22, B: 6, speed: 10 / KN, side: 0.28, turn: 0.022, ring: 30, wash: 0.025, foam: [0.2, 1, 0.112], stern: 11, eye: [0, 3.95, -4.4], hull: [[-2.8, -10.6], [2.8, -10.6], [3, -8], [3, 3], [1.9, 8], [0, 11], [-1.9, 8], [-3, 3], [-3, -8]] };      // the boat to Munkholmen
  const TUG = { turn: 0.052, ring: 23, wash: 0.05, scale: SMALL, L: 28 * SMALL, B: 10.8 * SMALL, top: 12.9, hull: [[-5.4, -13], [5.4, -13], [5.4, 3], [3.9, 9.5], [0, 14.2], [-3.9, 9.5], [-5.4, 3]].map(p => p.map(v => v * SMALL)) };
  /* How a big ship handles. `top` is full speed in m/s, `drag` how far she runs on, `helm` and `hold` how eagerly she turns and how soon she stops turning, `bow` and `stern` the
     push of the bow thruster and of the tug at the stern, `arm` how far from the middle they push, `k` her radius of gyration squared, `side` where her straight side begins and ends, `wind` the grip of the wind (ahead, sideways, turning), `walk` how the propeller turns her going astern. */
  const CARGO = { ...SHIP, hull: HULL, side: [55, -100], top: 6.2, drag: 350, slip: 30, helm: 1e-4, hold: 0.0133, bow: 0.008, stern: 0.008, arm: [85, 82], fade: 2.6, k: 2500, wind: [6e-6, 3e-5, 1.2e-7], walk: 3e-5 };
  /* MS Nordlys: lighter, faster, two propellers, and a stern thruster of her own instead of a tug. */
  const NORDLYS = { L: 121.8, B: 19.2, hull: [[-9.4, -59.4], [9.4, -59.4], [9.6, 20], [7.5, 45], [0, 60.9], [-7.5, 45], [-9.6, 20]], own: true, side: [20, -59.4], top: 10.3, drag: 800, slip: 20, helm: 1.9e-4, hold: 0.02, bow: 0.01, stern: 0.008, arm: [50, 50], fade: 1.6, k: 930, wind: [1e-5, 5e-5, 3e-7], walk: 0,
    foam: [0.64, 1, 0.62], eye: [9.2, 15.6, -46.4], size: 0.64 };
  /* Celebrity Apex: 306 metres, high as a block of flats, so the wind has a lot to push on. Four thrusters in the bow, and propellers aft that turn right round and push sideways too. */
  const APEX = { L: 306, B: 39, hull: [[-19.5, -147], [19.5, -147], [19.5, 62], [14, 112], [0, 152.5], [-14, 112], [-19.5, 62]], own: true, side: [50, -140], top: 11.7, full: 1.13, drag: 1300, slip: 30, helm: 4.5e-5, hold: 0.012, bow: 0.009, stern: 0.009, arm: [120, 125], fade: 2, k: 9000, wind: [6e-6, 4e-5, 6e-8], walk: 0,
    foam: [1.3, 1, 1.56], eye: [24, 33.2, -128], size: 1.45 };
  const shipOf = s => s.route.craft || CARGO;
  const SPEED_LIMIT = 10;

  const ORDERS = [-3, -2, -1, 0, 1, 2, 3, 4];
  const RPM = { '-3': -1, '-2': -0.65, '-1': -0.35, 0: 0, 1: 0.27, 2: 0.45, 3: 0.7, 4: 1 };

  const LEVELS = [
    { id: 'tr-hurtigruten', route: 'hurtigruten', name: 'Hurtigruten', cond: 'MS Nordlys from the fjord to Kystrutekai on Pir I', wind: 5, from: 300, gust: 0.15, current: 0.2, swell: 0.5, par: 440, sky: 'sunrise' },
    { id: 'tr-nidelva', route: 'nidelva', name: 'Nidelva', cond: 'Container ship Nordhavn up the river, midnight sun', wind: 6, from: 280, gust: 0.25, current: 0.45, swell: 0.6, par: 630, sky: 'midsummer' },
    { id: 'tr-dora', route: 'dora', name: 'Dora II', cond: 'Container ship Nordhavn through a gap, winter night', wind: 9, from: 310, gust: 0.35, current: 0.25, swell: 0.9, par: 640, sky: 'aurora' },
    { id: 'tr-turist', route: 'turist', name: 'Turistkai', cond: 'Cruise ship Celebrity Apex to the cruise pier', wind: 8, from: 320, gust: 0.3, current: 0.3, swell: 0.8, par: 560, sky: 'golden' },
    { id: 'tr-oil', route: 'oil', name: 'Oil run', cond: 'Tanker Fjordglimt from the oil rig to Fagervika', wind: 6, from: 300, gust: 0.2, current: 0.2, swell: 0.7, par: 520, sky: 'golden' },
    { id: 'tr-shuttle', route: 'shuttle', name: 'Munkholmen shuttle', cond: 'Tourist boat from Ravnkloa to Munkholmen', wind: 3, from: 280, gust: 0.15, current: 0.15, swell: 0.4, par: 250, sky: 'fjord' },
    { id: 'tr-leave', route: 'leave', name: 'Leaving port', cond: 'Celebrity Apex off the pier and out to sea, strong wind', wind: 14, from: 315, gust: 0.25, current: 0.3, swell: 1, par: 330, sky: 'midday' },
    { id: 'tr-last', route: 'lastboat', name: 'Last boat', cond: 'Tourist boat home from Munkholmen in a big storm', wind: 24, from: 345, gust: 0.3, current: 0.15, swell: 8, lee: 0.45, par: 270, sky: 'sunset+storm' },
    { id: 'tr-fog', route: 'blind', name: 'Heavy fog', cond: 'MS Nordlys to Pir II, when you can hardly see the bow', wind: 2, from: 300, gust: 0.1, current: 0.2, swell: 0.3, par: 420, sky: 'midday+thick' },
    { id: 'tr-tug', route: 'tug', name: 'Explore', cond: 'Your choice of boat, weather and starting place', wind: 4, from: 300, gust: 0.15, current: 0.15, swell: 0.6, par: 1, sky: 'fjord' },
  ];

  function hullAt(x, z, psi, H = HULL) {
    const s = Math.sin(psi), c = Math.cos(psi);
    return H.map(([a, f]) => [x + a * c + f * s, z + a * s - f * c]);
  }

  /* Routes: one harbour passage each. Everything a level needs to know about where it goes.
     A berth has its own axes: `dir` turns them clockwise, +along runs down the quay and +off points to the water. */
  const left = (track, m) => past(track, track.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - track[i][0], p[1] - track[i][1]), 0) - m);      // m metres before the end
  const past = (track, m) => s => trackPos(track, s.x, s.z) > m;
  function trackPos(T, x, z) {
    let best = 1e9, at = 0, run = 0;
    for (let i = 0; i < T.length - 1; i++) {
      const ex = T[i + 1][0] - T[i][0], ez = T[i + 1][1] - T[i][1], L = Math.hypot(ex, ez), q = clamp(((x - T[i][0]) * ex + (z - T[i][1]) * ez) / (L * L), 0, 1), d = Math.hypot(T[i][0] + ex * q - x, T[i][1] + ez * q - z);
      if (d < best) { best = d; at = run + q * L; } run += L;
    }
    return at;
  }
  const ROUTES = {};

  /* Where the water runs: `flows` is a list of [half width, centre line]. */
  function stream(flows, x, z) {
    const out = [0, 0];
    for (const [half, P] of flows) {
      let best = 1e9, tx = 0, tz = 0;
      for (let i = 0; i < P.length - 1; i++) {
        const ex = P[i + 1][0] - P[i][0], ez = P[i + 1][1] - P[i][1], L = Math.hypot(ex, ez), q = clamp(((x - P[i][0]) * ex + (z - P[i][1]) * ez) / (L * L), 0, 1), d = Math.hypot(P[i][0] + ex * q - x, P[i][1] + ez * q - z);
        if (d < best) { best = d; tx = ex / L; tz = ez / L; }
      }
      const k = clamp((half - best) / (half * 0.45), 0, 1); out[0] += tx * k; out[1] += tz * k;
    }
    return out;
  }
  const decode = str => { const v = str.split(',').map(Number), P = []; let x = 0, z = 0; for (let i = 0; i < v.length; i += 2) { x += v[i]; z += v[i + 1]; P.push([x / 2, z / 2]); } return P; };
  const quayside = (x, z, dir, off = 16.5) => ({ x: x - Math.sin(dir) * off, z: z + Math.cos(dir) * off, dir, wall: off, tol: 40 });   // from a point on the quay wall

  /* The 10 m depth contour round Munkholmen, traced from the Norwegian chart. A loaded ship draws about that much, so inside it she is aground. */
  const SHOAL = '800,91 815,91 828,93 840,105 850,115 865,122 880,133 895,148 901,162 898,175 899,190 910,203 922,212 918,222 905,240 895,255 884,270 881,285 880,297 872,308 855,315 840,318 828,332 810,345 798,365 785,385 775,400 774,420 768,450 763,470 758,500 758,520 755,555 751,575 742,585 744,610 744,635 739,650 750,668 759,680 760,700 755,715 745,727 735,727 720,718 712,700 700,682 690,665 684,640 675,625 660,620 647,612 640,595 625,582 618,560 616,535 612,510 616,490 615,475 628,440 630,420 638,400 641,380 640,365 646,352 640,340 625,320 614,300 618,285 630,279 655,277 675,267 682,250 690,230 700,215 718,205 723,190 721,170 715,155 712,140 722,130 740,120 755,110 775,96'.split(' ').map(p => p.split(',')).map(([u, v]) => [-2718.1 + 3.16576 * u, -3357.2 + 3.16576 * v]);
  /** How far a point lies inside an outline, 0 outside. */
  function within(P, x, z) {
    let near = 1e9, inn = false;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez), 0, 1); near = Math.min(near, Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z)); if ((a[1] > z) !== (b[1] > z) && x < ex * (z - a[1]) / ez + a[0]) inn = !inn; }
    return inn ? near : 0;
  }

  /* The Nidelva and the canal, from the first bridge at the river mouth to the railway bridge at Skansen: 2 to 4 m, enough for a tug, never for a ship. */
  /* The mouth of the river. It is deep right up to the first bridge (the person's wish), and there the bottom comes up: `a` metres out from the bridge, `v` from bank (-1) to bank (1). `five` and `ten` say how far out those depths begin. */
  const MOUTH = (() => {
    const at = (a, v) => [729 + 0.3846 * a + 0.923 * 58 * v, -97 - 0.923 * a + 0.3846 * 58 * v], five = v => 5 + 9 * Math.min(1, Math.abs(v)) ** 2, ten = v => 14 + 26 * Math.min(1, Math.abs(v)) ** 4;
    const line = (f, w) => Array.from({ length: 25 }, (_, i) => { const v = w * (i / 12 - 1); return at(f(v), v); });
    return { at, five, ten, line, uv: (x, z) => { const X = x - 729, Z = z + 97; return [0.3846 * X - 0.923 * Z, (0.923 * X + 0.3846 * Z) / 58]; }, shoal: [at(-60, -1.1), ...line(ten, 1.1), at(-60, 1.1)] };
  })();
  /* The creek under the cement silos: it nearly dries out, and no boat gets in. */
  const CREEK = [[1273.5, -908.5], [1279, -906], [1285, -911], [1307, -905], [1306, -891], [1274.6, -891]];
  /* The marina in Rosenborgbassenget: jetties [x, z, way out, length], rafts, and boats that lie with the stern to the quay. Places are metres along each quay, read off an aerial picture. */
  /* The outer end of Ila: the pale raft at the quay (x, z, heading, length, width), the floating jetty with the timber bridge down to it, and the boats: x, z, heading, length, hull, kind (0 open, 1 with a house, 2 under a cover) */
  const strip = (p, q, w) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [-(q[1] - p[1]) / l * w / 2, (q[0] - p[0]) / l * w / 2]; return [[p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]], [p[0] - n[0], p[1] - n[1]]]; };
  const ILA = { raft: [-1679.7, 449, -0.996, 33, 12], jetty: [[-1589.6, 528.2], [-1630, 501.9]], bridge: [[-1575.4, 522.4], [-1584.6, 527.6]],
    boats: [[-1603, 525, -0.994, 16, '#f0efe9', 1], [-1597, 519.5, -0.994, 13, '#b8322c', 1], [-1614.5, 516, 2.148, 10.5, '#f0efe9', 1], [-1610.8, 510.9, -0.994, 10.5, '#b04a34', 1], [-1624.4, 502, -0.994, 12.5, '#c8352c', 1], [-1587.6, 507.2, -0.994, 15, '#8f9a9c', 2], [-1627, 479, -0.994, 9, '#f0efe9', 1], [-1587.6, 518, -0.8, 5.5, '#a87a50', 0], [-1629, 523, 0.3, 4.8, '#f0efe9', 0], [-1645, 517, 0.5, 4.8, '#d9dcda', 0]] };
  /** How wide and how heavy (tonnes) a pleasure boat of this length is: 10 metres is 3.2 wide and weighs 7.5 tonnes. */
  const beamOf = L => 0.9 + 0.235 * L, boatMass = L => 0.0095 * L ** 2.9;
  const MARINA = (() => {
    const quay = (a, c, out) => { const l = Math.hypot(c[0] - a[0], c[1] - a[1]), e = [(c[0] - a[0]) / l, (c[1] - a[1]) / l]; return { at: t => [a[0] + e[0] * t, a[1] + e[1] * t], n: [e[1] * out, -e[0] * out] }; };
    const N = quay([784.5, 100], [911, 99.5], -1), W = quay([726, 37.5], [784.5, 100], -1), E = quay([911, 99.5], [928.5, 111.5], -1), H = quay([726.5, 82], [797.5, 153], 1), T = quay([797.5, 153], [930.5, 136], 1);
    const fingers = [], boats = [], berth = (q, jetties, list) => { for (const [t, l] of jetties) fingers.push([...q.at(t), ...q.n, l]); for (const [t, L, kind = 'cabin'] of list) { const p = q.at(t), o = 1 + L / 2; boats.push({ x: p[0] + q.n[0] * o, z: p[1] + q.n[1] * o, dx: q.n[0], dz: q.n[1], L, W: beamOf(L), kind }); } };
    berth(W, [[23, 5.5], [37, 5.5], [44.5, 5.5], [54, 6]], [[28, 5.5, 'open'], [32, 5.5, 'open'], [61.5, 6], [70, 6.5], [75, 5.5, 'open'], [79, 6.5], [82.6, 5.5, 'open']]);      // small ones on both sides of the way in
    berth(N, [[13.5, 10], [26, 10], [36.7, 10], [52.5, 9], [68.5, 9], [77, 9], [92.7, 8], [100.8, 9], [109, 8], [117, 9]], [[3.5, 13], [45.5, 9], [49.4, 9.5, 'sail'], [60, 9], [65.5, 8], [80.5, 9], [85, 9.5], [89.4, 9], [95.5, 8.5], [103.8, 8], [107, 0], [112, 8.5], [121.5, 10.5], [125.2, 6, 'open']].filter(q => q[1]));
    berth(E, [[8, 6], [18, 7]], [[5, 6.5, 'open'], [11.5, 6, 'open'], [14.5, 6, 'open']]);
    berth(H, [[13, 5.5], [31, 5.5], [46, 5.5], [65, 6]], [[5, 6], [9.5, 5.5, 'open'], [17.5, 6], [21.5, 6], [25.5, 5.5, 'open'], [37, 6], [41, 5.5, 'open'], [50, 6.5], [54, 6], [57.8, 6], [61.4, 5.5, 'open']]);
    berth(T, [[3.8, 7], [16.4, 9], [39.5, 9], [46.2, 9], [50.4, 9], [60.5, 9], [70, 8], [100.5, 8]], [[6.8, 7.5], [19.8, 12], [27.3, 10, 'sail'], [31.2, 7.5], [42.8, 9.5], [57, 11.5], [73.5, 7.5, 'open'], [77.5, 8], [97.5, 8.5], [105.5, 8], [111.5, 9, 'sail'], [126, 8]]);
    /* Solsiden: the long jetty in front of the curved flats, and the arms out into the river */
    berth(quay([673, 232], [740.5, 271], 1), [[24, 6], [34, 6], [48, 6], [60, 6], [70, 6]], [[8, 10], [13.5, 9], [28, 6.5, 'open']]);
    berth(quay([740.5, 271], [763, 303], 1), [[6, 5], [14, 5], [22, 5], [30, 4.5]], [[17.5, 6, 'open']]);
    for (const [x, z, up, down] of [[644, 222.5, [[3, 6], [8, 6, 'open'], [16, 7]], [[5, 6, 'open']]], [633.5, 252.5, [], [[9, 6, 'open']]], [622, 286, [[4, 6.5], [9, 7], [14, 7.5]], []], [614.5, 311, [], [[6, 7], [12, 8]]], [604, 339.5, [[5, 7.5], [11, 6, 'open']], []]]) { berth(quay([x, z], [x + 24, z + 8.6], 1), [], up); berth(quay([x, z + 2.8], [x + 24, z + 11.4], -1), [], down); }
    const poly = (x, z, dx, dz, w, l0, l1, bow = 1) => [[-w, l0], [w, l0], [w, l1 * bow], ...(bow < 1 ? [[0, l1]] : []), [-w, l1 * bow]].map(([u, f]) => [x + dx * f + dz * u, z + dz * f - dx * u]);
    const rafts = [[807, 101.7], [824.8, 101.7]];
    return { fingers, rafts, boats, obstacles: [...fingers.map(([x, z, dx, dz, l]) => ({ name: 'the jetty', kind: 'pier', soft: true, poly: poly(x, z, dx, dz, 0.55, 0, l) })), ...rafts.map(([x, z]) => ({ name: 'the raft', kind: 'pier', soft: true, poly: poly(x, z, 0, 1, 2.3, -1.5, 1.5) })), ...boats.map(b => ({ name: 'a moored boat', kind: 'boat', own: { x: b.x, z: b.z, psi: Math.atan2(b.dx, -b.dz), L: b.L, B: b.W, m: boatMass(b.L), tall: b.kind === 'sail' }, poly: poly(b.x, b.z, b.dx, b.dz, b.W / 2, -b.L / 2, b.L / 2, 0.55) })), { name: 'the wooden steps', kind: 'pier', soft: true, poly: [[952.8, 107.8], [966, 107.8], [966, 134], [952.8, 135]] }] };
  })();
  /* The low footbridges that close the two old dry docks at Solsiden. */
  const DOCKS = [{ from: [807.5, 266], to: [799.5, 283], wide: 3.4 }, { from: [773.5, 299], to: [762, 312], wide: 3 }];
  const RIVER = [[658, -124], [798, -70], [1300, -60], [1300, 3700], [-2400, 3700], [-2400, 800], [-1100, 700], [-800, 640], [-850, 592], [-800, 520], [-700, 520], [-600, 460], [-480, 372], [-260, 240], [-150, 150], [-100, 150], [0, 130], [200, 80], [400, 0], [560, -60]];

  /* Trondheim. x and z are metres from 63.437 N, 10.395 E. The outlines come from trondheim.js. */
  const DOCKED = [], FLEET = [], RIG = { x: -2163, z: -2822, psi: 0.35, legs: [] };                                   // ships that always lie moored, and the oil rig out in the fjord
  if (root.TRONDHEIM) {
    const shore = root.TRONDHEIM.solid.map(o => { const poly = decode(o), stone = poly.every(p => p[0] > -700 && p[0] < -360 && p[1] < -1640); return stone ? { name: 'the rocks off Munkholmen', kind: 'rock', poly } : { name: poly.every(p => p[0] > -700 && p[0] < -500 && p[1] < -1480) ? 'Munkholmen' : 'the shore', kind: 'land', soft: true, poly }; });
    const NID = [[52, [[600, 250], [720, -80], [975, -760], [1100, -1000]]], [150, [[1100, -1000], [1160, -1250], [1190, -1500], [1150, -2100]]]];                    // the river runs out through the harbour mouth
    const COAST = [[420, [[-3000, -1900], [-1500, -1500], [-600, -1150], [200, -1250], [1000, -1900], [2000, -2700]]]];       // and the fjord sets east along the town
    const river = (x, z) => { const k = clamp((z + 2300) / 1000, 0, 1), f = stream(NID, x, z), g = stream(COAST, x, z); return [f[0] * k + g[0] * 0.25, f[1] * k + g[1] * 0.25]; };
    const express = { x: 618.2, z: -687.4, psi: Math.atan2(18.5, 132), L: 122, B: 19.5 };                                        // the coastal express at Pir I
    const long = (m, L, B) => { const c = Math.cos(m.psi), n = Math.sin(m.psi); return [[-B / 2, -L / 2], [B / 2, -L / 2], [B / 2, L * 0.3], [0, L / 2], [-B / 2, L * 0.3]].map(([a, f]) => [m.x + a * c + f * n, m.z + a * n - f * c]); };
    const pontoon = [[4, -3], [29, -4], [53, -4], [53, 4], [29, 4], [4, 3]].map(([s, o]) => [-521.7 + 0.927 * s + 0.374 * o, -1556.5 - 0.374 * s + 0.927 * o]);
    const dolphins = [[128, -347], [271, -466]];                                                                                    // for the lines of long ships at the Turistkai
    const barges = [{ x: 1421.5, z: -386.8, psi: 0.532, L: 46, B: 14, c: ['#a8613f', '#8f7260'] }], saunas = [[1470.6, -501, 0.324, 26, 12], [1492.8, -562, 0.324, 14, 8]];                // the orange barge by Dora I, and the rafts with saunas on Strandveikaia: x, z, heading, length, width
    /* The King, an old car ferry that is a restaurant now, in the corner of Ladehammerkaia; the rafts and the office on piles at the pier between Dora I and Dora II: x, z, heading, length, width */
    const king = { x: 1515.4, z: -637.5, psi: 0.324, L: 62, B: 11 }, rafts = [[1380.6, -504.6, 0.124, 39.5, 12.6], [1357.6, -447.6, 0.541, 17, 12.5]], block = ([x, z, a, L, B]) => { const c = Math.cos(a), n = Math.sin(a); return [[-B / 2, -L / 2], [B / 2, -L / 2], [B / 2, L / 2], [-B / 2, L / 2]].map(([u, f]) => [x + u * c - f * n, z + u * n + f * c]); };
    ILA.solid = [{ name: 'the white raft at Ila', kind: 'pier', poly: block(ILA.raft) }, { name: 'the fishing jetty', kind: 'pier', poly: strip(...ILA.jetty, 2.8) }, { name: 'the fishing jetty', kind: 'pier', poly: strip(...ILA.bridge, 2.6) }, { name: 'the fishing jetty', kind: 'pier', poly: strip(ILA.bridge[1], ILA.jetty[0], 1.4) }, ...ILA.boats.map(([x, z, psi, l]) => ({ name: 'a fishing boat', kind: 'ship', own: { x, z, psi, L: l, B: l * (l > 8 ? 0.31 : 0.36), m: 0.016 * l ** 2.9 }, poly: long({ x, z, psi }, l, l * (l > 8 ? 0.31 : 0.36)) }))];
    /* the old timber jetty on the south-west side of the island, the loose piles beyond its end, and the swimming raft; drawn in munkholmen.js */
    const jetty = (s, o) => [-588 - 0.68 * s - 0.733 * o, -1491 + 0.733 * s - 0.68 * o], patch = (s, o, l, w) => [[-l, -w], [l, -w], [l, w], [-l, w]].map(([a, b]) => jetty(s + a, o + b));
    const oldJetty = [{ name: 'the old jetty', kind: 'pier', soft: true, poly: patch(12, 0, 12.4, 1.8) }, ...[[27, 2], [29, -2], [32, 1]].map(([s, o]) => ({ name: 'an old mooring pile', kind: 'pier', soft: true, poly: patch(s, o, 0.4, 0.4) })), { name: 'the swimming raft', kind: 'pier', soft: true, poly: [[-4.5, -2.5], [4.5, -2.5], [4.5, 2.5], [-4.5, 2.5]].map(([u, v]) => [-489 + u * 0.9394 + v * 0.3429, -1607 - u * 0.3429 + v * 0.9394]) }];
    const obstacles = shore.concat(ILA.solid, { name: 'The King', kind: 'ship', own: { ...king, hold: 1 }, poly: block([king.x, king.z, king.psi, king.L, king.B]) }, ...rafts.map(q => ({ name: 'a floating raft', kind: 'pier', poly: block(q) })), ...saunas.map(q => ({ name: 'a floating raft', kind: 'pier', own: { x: q[0], z: q[1], psi: q[2], L: q[3], B: q[4], hold: 1 }, poly: block(q) })), { name: 'the office on piles', kind: 'pier', poly: [[1354.5, -463.5], [1379.5, -460.2], [1380.5, -467.7], [1355.5, -471]] }, { name: 'the pier at Munkholmen', kind: 'pier', poly: pontoon }, ...oldJetty, { name: 'the coastal express', kind: 'ship', own: { ...express, hold: 1 }, poly: long(express, 122, 19.5) }, ...dolphins.map(([x, z]) => ({ name: 'a mooring dolphin', kind: 'pier', poly: [[-2, -2], [2, -2], [2, 2], [-2, 2]].map(([a, c]) => [x + a, z + c]) })), ...barges.map(m => ({ name: 'a moored barge', kind: 'ship', own: { ...m, hold: 1 }, poly: long(m, m.L, m.B) })));
    const buoys = [[-420, -1030, 'r'], [-830, -1700, 'r'], [-130, -3130, 'g'], [-620, -760, 'g'], [1072, -1112, 'g'], [1287, -1008, 'r']];
    const FAST = { kind: 'ferry', path: [[68.8, -106.7], [-41.2, -31.7], [-66, -14.8], [-150, 45], [-270, 20], [-430, -260], [-780, -1080], [-1900, -2000]], astern: 1, loop: 110, at: 0, dir: 1, speed: 15 }, 
      /* the Munkholmen boat: from the pontoon at Ravnkloa, on the east side of the cut under the low bridge, then straight across */
      ISLE = { kind: 'launch', astern: 1, path: [[-110.6, 320.3], [-118, 286], [-119.5, 279], [-113.5, 245], [-114, 215], [-120, 196], [-125.5, 176], [-130.5, 156], [-135, 140], [-139, 122], [-142, 104], [-145, 64], [-160, 37], [-192, 30], [-220, 2], [-390, -1480], [-411, -1566], [-428, -1585.2], [-439.6, -1580.6], [-461, -1572], [-478.6, -1564.9]], at: 1020, dir: 1, speed: 8 };
    /* ships that always lie here: the tanker at Bunker Oil and the gravel ship at Fagervika, with their ropes: [starboard, forward, height aboard, x, z, height ashore] */
    FLEET.push({ kind: 'tanker', name: 'the moored tanker', x: -2447, z: -778, psi: Math.atan2(-128, 66), scale: 0.74, L: 148, B: 22.2, lines: [[-7, 66, 9.6, -2551, -794, 4.5], [-7, 62, 9.4, -2542, -783, 4.5], [-10, 30, 7.4, -2500, -777, 4.2], [-10, -30, 7.4, -2446, -750, 4.2], [-10, -68, 7.6, -2405, -704, 4.6], [-8, -71, 7.6, -2364, -674, 4.6]] },
      { kind: 'bulk', name: 'the gravel ship', x: -2128.5, z: 4, psi: Math.atan2(-4, -62), L: 66, B: 12, lines: [[4, 28, 5, -2141, 38, 4.4], [5.4, 14, 3.8, -2142, 9, 4.4], [5.4, -16, 3.8, -2142, 4, 4.4], [4, -30, 3.8, -2141.5, -24, 4.4]] });
    for (const f of FLEET) obstacles.push({ name: f.name, kind: 'ship', own: { ...f, hold: 1 }, poly: long(f, f.L, f.B) });
    /* the oil rig: for ships the whole platform, because their masts would hit the deck. Small boats only have to mind the six columns, the pipes of the well and the two landings */
    { const { x, z, psi } = RIG, c = Math.cos(psi), n = Math.sin(psi), put = Q => Q.map(([a, d]) => [x + a * c - d * n, z + a * n + d * c]), box = (a, d, w, h) => put([[a - w, d - h], [a + w, d - h], [a + w, d + h], [a - w, d + h]]), round = (a, d, r) => put(Array.from({ length: 10 }, (_, i) => [a + r * Math.cos(i * Math.PI / 5), d + r * Math.sin(i * Math.PI / 5)]));
      obstacles.push({ name: 'the first bridge', kind: 'pier', poly: [MOUTH.at(-7, -1.05), MOUTH.at(-7, 1.05), MOUTH.at(7, 1.05), MOUTH.at(7, -1.05)] });      // it lifts for boats, but the opening is too narrow for ships
      obstacles.push({ name: 'the oil rig', kind: 'pier', poly: box(0, 0, 37, 44) }); for (const a of [-29, 29]) for (const d of [-30, 0, 30]) RIG.legs.push({ name: 'a leg of the oil rig', kind: 'pier', poly: round(a, d, d ? 5.9 : 4.7) }); RIG.legs.push({ name: 'the pipes of the well', kind: 'pier', poly: box(0, 6, 2.9, 2.5) }, ...[-36.4, 36.4].map(a => ({ name: 'the landing on the oil rig', kind: 'pier', poly: box(a, 30, 2, 3) }))); }
    /* the tanker jetty at Fagervika, the mooring posts beside it, and the platform at Bunker Oil */
    obstacles.push(...MARINA.obstacles, ...DOCKS.map(({ from: a, to: c, wide }) => { const l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = [-(c[1] - a[1]) / l * wide / 2, (c[0] - a[0]) / l * wide / 2]; return { name: 'the footbridge', kind: 'pier', soft: true, poly: [[a[0] + n[0], a[1] + n[1]], [c[0] + n[0], c[1] + n[1]], [c[0] - n[0], c[1] - n[1]], [a[0] - n[0], a[1] - n[1]]] }; }), { name: 'the stones in the creek', kind: 'land', soft: true, poly: CREEK }, { name: 'the old mooring post', kind: 'pier', soft: true, poly: [[1257, -899.6], [1260.6, -899.6], [1260.6, -896], [1257, -896]] });
    for (const Q of [[[-2212.4, -291], [-2217.4, -349], [-2254, -347], [-2254, -292]], ...[[-2208, -238], [-2224, -404]].map(([x, z]) => [[x - 2.6, z - 2.6], [x + 2.6, z - 2.6], [x + 2.6, z + 2.6], [x - 2.6, z + 2.6]]), [[-2440, -733], [-2443, -756], [-2499, -784], [-2502, -770]], [[1625, -1307], [1597, -1304], [1593, -1281], [1623, -1282]]]) obstacles.push({ name: Q[0][0] > 0 ? 'the fishing quay' : 'the jetty', kind: 'pier', soft: true, poly: Q });
    const add = (id, r) => { ROUTES[id] = { data: root.TRONDHEIM, express, barges, king, rafts, saunas, light: [1086, -1051], shoals: [{ name: 'the Munkholmen shoal', poly: SHOAL }, { name: 'the bed of the river', poly: RIVER }, { name: 'the bed of the river', poly: MOUTH.shoal }], buoys, obstacles, flow: river, sea: [-900, -1700], limited: s => s.phase > 0, out: s => s.x < -3300 || s.x > 2300 || s.z < -4100 || s.z > 700, ...r }; };
    const T1 = [[-1750, -3350], [-1420, -2700], [-1130, -2050], [-920, -1480], [-700, -1040], [-300, -940], [120, -985], [420, -985], [560, -950], [632, -880], [634, -800], [617.2, -687.6]];
    const T2 = [[-1300, -3420], [-800, -3370], [-150, -3300], [330, -3080], [700, -2640], [960, -2050], [1080, -1500], [1140, -1140], [1120, -980], [1010, -745], [960, -625]];
    const T3 = [[-1700, -3220], [-900, -3310], [-150, -3310], [330, -3090], [700, -2640], [1000, -2050], [1160, -1560], [1200, -1200], [1222, -1000], [1229, -860], [1226, -770], [1192, -650]];
    /* MS Nordlys comes home to her own quay, on the east side of Pir I. The one that always lies there is away in this mission */
    add('hurtigruten', { ship: 'nordlys', craft: NORDLYS, start: { x: -1750, z: -3350, psi: 2.67 }, track: T1, berth: { ...quayside(606.2, -689.1, -1.4316, 11.1), near: 60, tol: 14, name: 'Kystrutekai on Pir I' },
      obstacles: obstacles.filter(o => o.name !== 'the coastal express'), tugWait: { x: 0, z: 0, psi: 0, side: 1 },
      gates: [left(T1, 1840), left(T1, 620)], limited: left(T1, 1450), traffic: [FAST, ISLE],      // she is fast, so there is some room to slow down before the limit counts
      say: [
        ['Trondheim Port', 'Good morning, Nordlys, and welcome to Trondheim. Munkholmen lies ahead, with shallows reaching a long way north of it. Pass west of them, outside the two red buoys.'],
        ['Trondheim Port', `You are coming into the port, so slow down to ${SPEED_LIMIT} knots. The fast ferry and the Munkholmen boat both cross here.`],
        ['Chief mate', 'Round the end of Pir I and swing to starboard into the basin between the two piers. Slow down now, it is narrow and a dead end. Kystrutekai is on your starboard side. We have no tug, so use the thrusters at bow and stern.'],
      ] });
    add('nidelva', { start: { x: -1300, z: -3420, psi: 1.67 }, track: T2, berth: { ...quayside(1009, -632, 1.967), near: 100, name: 'Transittkaia' }, tugWait: { x: 760, z: -1300, psi: 2.2, side: 1 },
      gates: [left(T2, 1587), left(T2, 617)], traffic: [{ ...FAST, at: 1500 }, ISLE],
      say: [
        ['Trondheim Port', 'It is near midnight and the sun is still up. The shoal north of Munkholmen has only 3 to 6 metres over it. Go round outside the green buoy, then make for the breakwater.'],
        ['Trondheim Port', 'The tug is with you. Round the breakwater and turn to starboard into the river mouth.'],
        ['Pilot', 'The Nidelva is running out against you, so she will stop sooner than you expect. Your berth is on the port side.'],
      ] });
    add('dora', { start: { x: -1700, z: -3220, psi: 1.45 }, track: T3, berth: { ...quayside(1148, -632, -1.138), near: 95, tol: 22, name: 'Dora II' }, tugWait: { x: 1010, z: -1450, psi: 2.8, side: 1 },
      gates: [left(T3, 1471), left(T3, 271)], traffic: [{ ...FAST, at: 2000 }, ISLE],
      say: [
        ['Trondheim Port', 'Clear and cold. The wind will set you down on the Munkholmen shoal, so stay well north of the green buoy. Then steer for Nyhavna and Dora II.'],
        ['Trondheim Port', 'The tug is with you. The gap ahead is 110 metres wide. Line up early and go through slowly.'],
        ['Pilot', 'Stop before the slip at the end. Your berth in Dora II is on the starboard side, across from the pier with the big white crane.'],
      ] });
    const T4 = [[-2750, -2640], [-2000, -2350], [-1380, -1930], [-980, -1480], [-690, -1060], [-500, -830], [-350, -660], [-215, -555], [-85, -510], [20, -530], [113, -545]];      // she lies parallel to the pier well before she comes near it: her bow needs 150 metres to swing
    const head = quayside(183.75, -439.75, 2.3193), long_ = quayside(183.75, -439.75, 2.3193, 21.5);      // the cruise ship is wider, so her middle lies further out
    add('turist', { ship: 'apex', craft: APEX, start: { x: -2750, z: -2640, psi: 1.94 }, track: T4, dolphins, berth: { ...long_, near: 130, name: 'the Turistkai' }, tugWait: { x: 60, z: -760, psi: -2.4, side: 1 },
      gates: [left(T4, 1200), left(T4, 420)], traffic: [{ ...FAST, at: 900 }, ISLE],
      say: [
        ['Trondheim Port', 'Good evening, Celebrity Apex. You are one of the biggest ships that ever came here. You are coming in from the west. Leave Munkholmen and both red buoys to port, and keep south of the island.'],
        ['Trondheim Port', 'The Turistkai is the cruise pier right ahead, off Brattøra: a short concrete pier head, only a third as long as you are. Start slowing down now, 130 000 tons take their time.'],
        ['Pilot', 'Swing to port while you are still well clear, your bow needs 150 metres of room. Stop when you lie along the pier, starboard side to. The wind pushes you onto it, and she catches a lot of it. Hold her off with the thrusters at bow and stern, and let her down gently.'],
      ] });

    /* Oil from the rig to the tank farm at Fagervika: out from under the rig, round it, and south along the west shore with a full ship. */
    const T5 = [[-2230, -3010], [-2020, -2990], [-1890, -2870], [-1850, -2600], [-1880, -2150], [-1960, -1650], [-2060, -1150], [-2150, -760], [-2188, -520], [-2196, -318]];
    add('oil', { ship: 'tanker', start: { x: -2230, z: -3010, psi: 1.5 }, track: T5, berth: { ...quayside(-2215.2, -319.5, Math.atan2(-56, -5.4)), near: 120, name: 'Fagervika' }, tugWait: { x: -1980, z: -1120, psi: 2.9, side: -1 },
      gates: [left(T5, 1250), left(T5, 430)], traffic: [{ ...FAST, at: 1500 }, ISLE],
      say: [
        ['Rig control', 'Trondelag Bravo here. Your tanks are full and the hose is off. Go ahead slowly, turn to starboard round the rig, and keep 100 metres away from our legs.'],
        ['Trondheim Port', 'The tug is with you. The tank farm at Fagervika is ahead under the hill, past Bunker Oil. You are heavy, so start slowing down early.'],
        ['Pilot', 'The jetty is on your starboard side. Stop her abreast of the loading arms and let the tug push her in, very gently. You have oil on board.'],
      ] });

    /* The free trip by tug. She fits where ships do not, so she needs the banks further in, the marina piers and the bridges, which open for her. */
    const strips = (P, name, deep, closed = true) => P.map((a, i) => {
      const c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = [(c[1] - a[1]) / L * deep, -(c[0] - a[0]) / L * deep]; return L > 0.05 && { name, kind: 'land', soft: true, poly: [a, c, [c[0] + n[0], c[1] + n[1]], [a[0] + n[0], a[1] + n[1]]] };
    }).filter(Boolean);
    const inward = P => P.reduce((t, a, i) => { const c = P[(i + 1) % P.length]; return t + a[0] * c[1] - c[0] * a[1]; }, 0) > 0 ? -1 : 1, near = o => o.poly.some(p => p[0] > -2900 && p[0] < 2800 && p[1] < 2800);
    const extra = [], fits = o => near(o) && (Math.max(o.poly[0][1], o.poly[1][1]) > 150 || o.poly[0][0] > 1500 || o.poly[0][0] < -2100);
    for (const l of root.TRONDHEIM.land) for (const q of l) { const P = decode(q); extra.push(...strips(P, 'the shore', 7 * inward(P)).filter(fits)); }
    for (const q of root.TRONDHEIM.piers) { const P = decode(q); extra.push(...strips(P, 'a pier', 0.8 * inward(P)).filter(fits)); }
    /* The bridges. The middle of each one opens in two leaves for the tug: `at` is the middle of the opening, u runs along the deck.
       nidaros.js draws them from the same numbers. */
    const LAND = root.TRONDHEIM.land.flatMap(l => l.map(decode)), dry = (x, z) => LAND.some(P => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; });
    const OLD = 17;                                                                // the Old Town Bridge: only the side span on the town side was ever a drawbridge
    /* Where the canal meets the boat harbour the railway yard and two streets cross it on one low, wide bridge that never moves: `under` metres of
       air, `top` to the deck. Room for the Munkholmen boat, not for the tug. u runs along the tracks towards the west, v across them towards the canal. */
    const HIGH = 0, over = { top: 5.9, under: 5, ry: Math.atan2(-0.521, -0.853), at: (u, v) => [-133 - 0.853 * u + 0.521 * v, 160 + 0.521 * u + 0.853 * v], uv: (x, z) => [-0.853 * (x + 133) + 0.521 * (z - 160), 0.521 * (x + 133) + 0.853 * (z - 160)] };
    over.roof = [[-1, 39.5], [27, 39.5], [9, -31.5], [-23, -31.5]].map(p => over.at(...p)); extra.push({ name: 'the low bridge', kind: 'land', soft: true, low: over.under, poly: over.roof });
    const RAIL = 5;                                                                // the railway bridge at Skansen: one long leaf, hinged at a pier near the west bank
    const FIXED = [HIGH, 1, 2, 6, 8];                                              // the low one, Elgeseter bridge behind its shoal, one far up the river, and the two ends of the curved road bridge at Skansen
    const lifts = root.TRONDHEIM.bridges.map((q, id) => {
      const poly = decode(q), mx = poly.reduce((t, p) => t + p[0], 0) / poly.length, mz = poly.reduce((t, p) => t + p[1], 0) / poly.length; let far = [0, 0, 0];
      for (const a of poly) for (const c of poly) { const d = Math.hypot(c[0] - a[0], c[1] - a[1]); if (d > far[0]) far = [d, c[0] - a[0], c[1] - a[1]]; }
      let e = [far[1] / far[0], far[2] / far[0]]; { let xx = 0, xz = 0, zz = 0; poly.forEach((a, i) => { const c = poly[(i + 1) % poly.length], x = c[0] - a[0], z = c[1] - a[1], w = Math.hypot(x, z) + 1e-9; xx += x * x * w; xz += x * z * w; zz += z * z * w; }); const t = Math.atan2(2 * xz, xx - zz) / 2; e = [Math.cos(t), Math.sin(t)]; }
      const uv = p => [(p[0] - mx) * e[0] + (p[1] - mz) * e[1], -(p[0] - mx) * e[1] + (p[1] - mz) * e[0]], Q = poly.map(uv), u0 = Math.min(...Q.map(p => p[0])), u1 = Math.max(...Q.map(p => p[0]));
      const cross = u => { const v = []; Q.forEach((a, i) => { const c = Q[(i + 1) % Q.length]; if ((a[0] > u) !== (c[0] > u)) v.push(a[1] + (c[1] - a[1]) * (u - a[0]) / (c[0] - a[0])); }); return [Math.min(...v), Math.max(...v)]; }, xz = (u, v) => [mx + u * e[0] - v * e[1], mz + u * e[1] + v * e[0]];
      let run = [0, 0], from = null; for (let u = u0 + 0.5; u <= u1; u += 1) { const [a, c] = cross(u), wet = !dry(...xz(u, a - 1)) && !dry(...xz(u, c + 1)); if (wet && from === null) from = u; if (from !== null && (!wet || u + 1 > u1)) { if (u - from > run[1] - run[0]) run = [from, u]; from = null; } }
      const opens = !FIXED.includes(id) && run[1] - run[0] > 15, old = id === OLD, rail = id === RAIL, half = !opens ? 0 : old ? 7.5 : rail ? 17 : Math.min(14, (run[1] - run[0]) / 2 - 1), um = old ? run[0] + 2 + half : (run[0] + run[1]) / 2 + (rail ? 4.5 : 0);
      const cut = (P, u, sg) => { const out = []; P.forEach((a, i) => { const c = P[(i + 1) % P.length], p = (a[0] - u) * sg, q = (c[0] - u) * sg; if (p >= 0) out.push(a); if (p * q < 0) out.push([u, a[1] + (c[1] - a[1]) * p / (p - q)]); }); return out; };
      const vv = cross(um), at = xz(um, (vv[0] + vv[1]) / 2);
      const parts = opens ? [cut(Q, um - half, -1), cut(Q, um + half, 1)] : [Q], leaves = opens ? [cut(cut(Q, um - half, 1), um, -1), cut(cut(Q, um, 1), um + half, -1)] : [], back = P => P.map(p => xz(...p));
      if (opens) { const V = leaves.flat().map(p => p[1]), lo = Math.min(...V), hi = Math.max(...V); extra.push({ name: 'the bridge', kind: 'land', soft: true, lift: id, poly: [[um - half, lo], [um + half, lo], [um + half, hi], [um - half, hi]].map(p => xz(...p)) }); }
      for (const P of parts.map(back)) if (P.length > 2 && id !== HIGH) extra.push(...strips(P, 'the bridge', 1.5 * inward(P)).filter(near));
      if (rail) for (const [a, c, d, f, name] of [[1.1, 1.9, -17, -5.6, 'the timber fender'], [1.1, 1.9, 5.6, 22, 'the timber fender'], [-7.5, 1, -12.2, -5.6, 'the bridge']]) extra.push({ name, kind: 'land', soft: true, poly: [[a, d], [c, d], [c, f], [a, f]].map(p => xz(um - half + p[0], vv[0] / 2 + vv[1] / 2 + p[1])) });      // the fence of piles along the channel, and the keeper's cabin on its stilts
      return { id, opens, old, rail, high: id === HIGH && over, wet: run.map(u => u - um), at, dir: Math.atan2(e[1], e[0]), half, ends: [xz(u0, 0), xz(u1, 0)], hinges: opens ? [um - half, um + half].map(u => { const [a, c] = cross(u); return { at: xz(u, (a + c) / 2), w: c - a }; }) : [], parts: parts.map(back), leaves: leaves.map(back) };
    });
    /* rubble along the shore on both sides of the Turistkai: [x, z] on the edge of the quay and the way out to the water */
    const rubble = [[[328, -503], [252, -431.5], [219, -405], [186, -374], [134.5, -330], [40.5, -242], [17.5, -221], [-132.5, -81], [-160, -54], [-164.5, -49], [-176, -35], [-189, -14.5], [-192.5, -4.5], [-190, 1.5], [-185, 5.5], [-179, 5], [-174, -1.5]], [[-126, 104.6], [-54.5, 59], [22, 14.5]], [[158, -116.7], [97, -169.2]], [[135, -95.7], [99, -134.4]],
      /* Pir II: the whole west and north side, and the north end of the river side; then Pir I, from the Turistkai up its west side and round the outer end */
      [[604, -472], [654, -498.5], [758.5, -771.5], [788, -783.5], [861.5, -822], [882, -838], [948.5, -885]], [[951, -881.5], [934, -826], [907.5, -759], [906.5, -744]], [[328, -503], [331.5, -505.5], [343, -520], [360.5, -589], [419.5, -763.5], [440.5, -805], [461, -814], [483.5, -811.5], [581, -782.5], [595.5, -768.5]],
      /* the pier between Dora I and Dora II: round the scrap yard, and its west side */
      [[1310, -652], [1365, -625.5], [1361, -570]], [[1256.5, -479], [1265, -513.5], [1274, -567]],
      /* the pier by the Nidelva: from where the berth ends, round the head, and down to the corner in Dora II */
      [[1058.5, -748], [1099.5, -845.5], [1112.5, -855.5], [1130, -862.5], [1145, -859.5], [1161, -850], [1173, -839.5], [1179.5, -830.5], [1179.5, -809.5], [1164, -720.5]],
      /* the bank of the Nidelva, from where the ship lies at Transittkaia up to Pirbrua */
      [[960, -513], [935.5, -455], [927, -427], [924, -414], [867.5, -290], [808, -141.5], [797, -116]]].map(P => P.map((p, i) => {
      const a = P[Math.max(0, i - 1)], c = P[Math.min(P.length - 1, i + 1)], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = [(c[1] - a[1]) / L, -(c[0] - a[0]) / L], k = dry(p[0] + n[0] * 5, p[1] + n[1] * 5) ? -1 : 1; return [p[0], p[1], n[0] * k, n[1] * k];
    }));
    for (const P of rubble) P.slice(1).forEach((c, i) => { const a = P[i]; extra.push({ name: 'the rocks', kind: 'land', poly: [[a[0], a[1]], [c[0], c[1]], [c[0] + c[2] * 6.5, c[1] + c[3] * 6.5], [a[0] + a[2] * 6.5, a[1] + a[3] * 6.5]] }); });
    ROUTES.hurtigruten.obstacles = ROUTES.hurtigruten.obstacles.concat(extra.filter(o => o.name === 'the rocks' && o.poly.every(p => p[0] > 320 && p[0] < 800 && p[1] < -460)));      // the rocks on both sides of the way in
    extra.push({ name: 'the stony beach', kind: 'land', soft: true, poly: [[1306, -889], [1277, -889], [1279.5, -873], [1286, -858], [1294.5, -843], [1302, -829], [1306, -829]] }, { name: 'the oil platform', kind: 'land', poly: [[-2, -8], [20, -8], [20, 27], [-2, 27]].map(([u, v]) => [1392.1 - 0.608 * u - 0.794 * v, -1192.8 - 0.794 * u + 0.608 * v]) }, ...root.Coast.obstacles(LAND, dry));
    /* the timber steps on Brattørkaia, and the two fast boats that lie outside the piers of their terminal */
    for (const [a, c] of [[[22, 14.5], [32.5, 1.5]], [[32.5, 1.5], [137, -93.5]]]) { const l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = [(c[1] - a[1]) / l * 4.3, -(c[0] - a[0]) / l * 4.3]; extra.push({ name: 'the timber steps', kind: 'land', soft: true, poly: [a, c, [c[0] + n[0], c[1] + n[1]], [a[0] + n[0], a[1] + n[1]]] }); }
    const cats = [{ x: 93.1, z: -88.1, psi: Math.atan2(-0.733, -0.681) }, { x: 59.7, z: -135.2, psi: Math.atan2(-0.852, -0.523) }];
    for (const q of cats) extra.push({ name: 'the fast boat', kind: 'ship', own: { ...q, L: 40, B: 11.4, m: 130, hold: 1 }, poly: long({ ...q, psi: q.psi - Math.PI / 2 }, 40, 11.4) });
    /* St Olavs Pir, the headland on the west side of the way out: big inflated fenders along its east side, t metres from the notch where the hut hangs over the water */
    const pir = (t, o) => [-170.5 + 0.0952 * t + 0.9955 * o, 64 + 0.9955 * t - 0.0952 * o], bumpers = [12, 19.5, 33, 40.5, 54, 61.5];
    for (const t of bumpers) extra.push({ name: 'the big rubber fender', kind: 'land', soft: true, poly: [[t - 2.4, 0], [t + 2.4, 0], [t + 2.4, 2.5], [t - 2.4, 2.5]].map(p => pir(...p)) });
    extra.push({ name: 'the hut on the pier', kind: 'land', soft: true, poly: [[0.4, 0], [3.4, 0], [3.4, 3.3], [0.4, 3.3]].map(p => pir(...p)) });
    /* the narrow inlet at the inner end of Nyhavna: the solid pieces of the map stop short of it, so its banks are made from the outline of the land */
    for (const P of LAND) P.forEach((p, i) => {
      const q = P[(i + 1) % P.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; if (L < 0.2 || mx < 1108 || mx > 1168 || mz < -440 || mz > -366) return;
      let nx = (q[1] - p[1]) / L, nz = -(q[0] - p[0]) / L; if (!dry(mx + nx * 0.5, mz + nz * 0.5)) { nx = -nx; nz = -nz; } if (!dry(mx + nx * 0.5, mz + nz * 0.5)) return;
      extra.push({ name: 'the quay', kind: 'land', soft: true, poly: [p, q, [q[0] + nx * 5, q[1] + nz * 5], [p[0] + nx * 5, p[1] + nz * 5]] });
    });
    /* clusters of three piles in the canal at Skansen, off the rocks and along the pontoon */
    const piles = [[-704, 588], [-672, 581], [-640, 570], [-614, 559.5], [-664, 620.5], [-632, 613], [-596, 601.5], [783, -806], [763, -798], [750, -793], [743, -786], [741, -781], [732, -774], [721, -760]];      // the last seven stand off the end of Pir II
    for (const [x, z] of piles) extra.push({ name: 'the mooring piles', kind: 'land', poly: [[x - 1, z - 1], [x + 1, z - 1], [x + 1, z + 1], [x - 1, z + 1]] });
    /* pontoons: the one by Pirbrua with the yellow boat, and the one of the university next to Dora II. The strip covers the small boats that lie there */
    const floats = [{ x: 791, z: -158, psi: 0.381, L: 36, W: 5 }, { x: 1237.7, z: -487, psi: 0.124, L: 60, W: 5 }];
    for (const q of floats) extra.push({ name: 'the pontoon', kind: 'pier', poly: block([q.x, q.z, q.psi, q.L, q.W]) });
    { const by = (q, t, o) => [q.x + Math.sin(q.psi) * t + Math.cos(q.psi) * o, q.z - Math.cos(q.psi) * t + Math.sin(q.psi) * o, q.psi], [J, N] = floats;
      for (const [x, z, psi, L, B] of [[...by(J, 1, -4.7), 13, 4], ...[0, 1, 2, 3, 4].map(i => [...by(N, -16 + i * 9.5, -3.9), 6.4, 2.3]), [1134, -444, 0.42, 14, 4.4], [1142.5, -463, 0.42, 13, 4], [1152, -441.5, 0.42, 11, 3.6]]) DOCKED.push({ x, z, psi, L, B, m: L > 10 ? 0.016 * L ** 2.9 : boatMass(L) }); }
    for (const q of DOCKED) extra.push({ name: 'a moored boat', kind: 'boat', own: q, poly: long(q, q.L, q.B) });
    const home = { x: 20, z: -560, psi: -0.52 };
    const ship2 = { x: -146.6, z: 329.4, psi: -0.6, L: 25, B: 6.4 };                                                              // the old two-master beside the fish hall
    extra.push({ name: 'the old sailing ship', kind: 'ship', own: { ...ship2, m: 110, hold: 1, tall: 1 }, poly: long({ ...ship2, psi: ship2.psi - Math.PI / 2 }, ship2.L, ship2.B) });
    add('tug', { boat: TUG, roam: true, start: home, track: [[home.x, home.z], [home.x - 1, home.z - 2]], berth: { ...head, near: -1e9, name: '' }, tugWait: { ...home, side: 1 }, obstacles: obstacles.filter(o => o.name !== 'the oil rig' && o.name !== 'the first bridge').concat(RIG.legs, extra), limits: [-2860, -4000, 2720, 2690], lifts, dry, rubble, piles, floats, pir, bumpers, cats, galeas: ship2,
      gates: [() => false, () => false], limited: () => false, out: () => false, traffic: [{ ...FAST, at: 1200 }, { ...ISLE, at: 0, wait: 100, dwell: [45, 15] }],
      say: [['Deckhand', 'She is all yours, go wherever you like. The rudder centres itself when you let go, and the thrusters push bow and stern sideways, even when she is lying still.']],
      places: [                                                                      // x, z, how near, what the deckhand tells you
        [-142, 95, 34, 'That bridge is too low for us: five metres of air, and we are eight metres tall. Only the Munkholmen boat slips under. To get into the canal we go round by the river.'],
        [-113, 226, 30, 'That bridge is too low for us: five metres of air, and we are eight metres tall. Only the Munkholmen boat slips under. The way out is by the river.'],
        [80, -125, 75, 'Trondheim hurtigbåtterminal. The fast boats leave from these two piers, out along the fjord and all the way to Kristiansund.'],
        [-585, -1560, 330, 'Munkholmen. It was a monastery in the Middle Ages, then a fortress and a prison. These days people come here to swim.'],
        [-350, -2000, 330, 'We are over the Munkholmen shoal. Too shallow for a big ship, but no trouble for us.'],
        [1086, -1051, 130, 'That is the small light at the end of the breakwater. Go round it to reach the river and Nyhavna.'],
        [1500, -640, 62, 'That white ship in the corner is The King. She was a car ferry once, now she is a restaurant that stays at the quay.'],
        [1410, -700, 85, 'Ladehammerkaia. Old warehouses, a cement works, and a round concrete tower that was an air raid shelter in the war.'],
        [1400, -590, 72, 'The scrap yard. Old cars and iron go in one end and leave by ship. The orange colour is rust.'],
        [1490, -560, 200, 'Dora I. The Germans built it as a submarine bunker in the Second World War. It was too massive to pull down, so now it holds archives.'],
        [1140, -885, 90, 'The mortar works. The round silo with the red cap is full of cement, and the rocks all round keep the waves off the yard.'],
        [1198, -540, 48, 'The jetty with the small boats belongs to the university. Behind it are the workshops where they build and test things for the sea.'],
        [1235, -640, 190, 'Dora II. This was going to be a second submarine bunker, but it was never finished.'],
        [184, -440, 110, 'The Turistkai. In summer the big cruise ships lie here.'],
        [905, -640, 75, 'Pir II, between Pir I and the river. Cargo halls, workshops and, out at the end, a yard full of concrete pipes and paving stones.'],
        [640, -690, 170, 'Pir I. The coastal express calls here on its way along the coast.'],
        [800, -330, 330, 'This is the mouth of the Nidelva. The bridges lift for us, so we can go up past the old town, as far as Elgeseter bridge.'],
        [850, 118, 95, 'Rosenborgbassenget. There was a shipyard here once. Now it is flats all round and a marina in the middle, so go slowly and mind the boats.'],
        [752, 250, 48, 'Solsiden. Ships were built here for more than a century. The brick halls are restaurants now, the dry docks are closed by footbridges, and the old crane was left standing as a memento.'],
        [470, 640, 190, 'These are the old wharves. Merchants loaded their goods straight from the river here.'],
        [317, 976, 110, 'The Old Town Bridge. There has been one here since 1681. Only the short span between the two red gates opens, on the town side.'],
        [345, 1115, 75, 'The flat rocks on the east bank are at the Gåsaparken. There are only two metres of water here, so keep to the other side.'],
        [40, 1455, 125, 'Elgeseter bridge. The river runs over a shoal here, with flat rocks in the middle. This is as far as even a tug can go.'],
        [250, 1240, 190, 'There is Nidaros Cathedral, built over the grave of Saint Olav.'],
        [-108, 305, 85, 'Ravnkloa, at the end of Munkegata. The boat to Munkholmen leaves from this pontoon and takes the short way out, under the low bridge.'],
        [-168, 75, 48, 'St Olavs Pir. The little hut hangs over the water on piles. No boats lie here, only those big inflated fenders.'],
        [-185, -10, 70, 'Blåbærstupet, the end of the breakwater. The white tower on four legs is the harbour light.'],
        [250, 172, 62, 'Up there is Trondheim central station: the yellow one is from 1881, and the glass tower with the clocks is the lift to the walkway over the tracks.'],
        [1330, -1230, 150, 'That is a real piece of an oil platform: Albuskjell, from the North Sea. It came here for training, and now the divers have their club in it.'],
        [1215, -935, 105, 'Under Ladehammeren: the cement silos, and the big white megaphone on the square. Shout into it and the whole fjord hears you.'],
        [60, 190, 165, 'This is the canal. It cuts between the old town and Brattøra.'],
        [80, -170, 260, 'The harbour basin at Brattøra. The building with the box of lights on its roof is Rockheim, the museum of pop and rock.'],
        [-935, 395, 75, 'That is Skansen fyr, the little lighthouse at the entrance to the boat harbour. It says 1916 over the door.'],
        [-900, 480, 260, 'Skansen. The railway crosses the canal on that big lifting bridge from 1918. The block of concrete at the back balances the span, so it takes very little to lift it.'],
        [1620, -1330, 110, 'Fiskebrygga, the fishing quay. People stand here with a rod in all kinds of weather.'],
        [1830, -1500, 170, 'Korsvika. On a warm day half the town is here, on the sand between the rocks.'],
        [2130, -1900, 230, 'Those cliffs are Østmarkneset. It is deep right up to the foot of them, but mind the ledges.'],
        [2540, -2310, 190, 'Ladekaia, on the northern tip: a café in an old hall, and a rusty crane by the little harbour. There is just room for us in there, if you go in slowly.'],
        [-1665, 478, 85, 'The fish landing at Ila. The fishing boats lie at the jetty, and the old silo tower stands behind.'],
        [-1300, 450, 230, 'Ilakaia. The tall tubes are grain silos, and the white block beside them is the old mill.'],
        [-1800, 440, 220, 'Ilsvika. There used to be factories here. Now it is flats, and a beach.'],
        [-2085, 0, 130, 'Fagervika. That little ship brings sand and gravel for the concrete works.'],
        [-2160, -310, 150, 'The tank farm at Fagervika. Tankers from the rig unload at this jetty.'],
        [-2400, -860, 200, 'Bunker Oil. Ships come here to fill up, and there is nearly always a tanker lying alongside.'],
        [-2163, -2822, 330, 'Trondelag Bravo, the oil rig. Look at the flame! We are small enough to go in under the deck. Slowly, and keep clear of the legs.'],
        [-1500, -3300, 700, 'Out on the open fjord. It runs about 130 kilometres inland, the third longest in Norway.'],
      ] });
    /* The same free trip with the boat to Munkholmen, which fits under the low bridge, and with the two big ships, which need deep water. */
    { const T = ROUTES.tug, by = { 0: 'The low bridge at the end of the canal. Five metres of air is just enough for us, so keep to the middle.', 1: 'The low bridge. We fit under it, and it is the short way out to the fjord.' };
      add('roamboat', { ...T, boat: BOAT, traffic: [{ ...FAST, at: 1200 }], places: T.places.map((p, i) => by[i] ? [...p.slice(0, 3), by[i]] : p),
        say: [['Deckhand', 'No passengers today, so she is all yours. She does ten knots at most and turns best with some way on.']] });
      add('roamship', { roam: true, ship: 'tanker', start: { x: -2230, z: -3010, psi: 1.5 }, track: [[-2230, -3010], [-2229, -3010]], berth: { ...head, near: -1e9, name: '' }, tugWait: { x: 0, z: 0, psi: 0, side: 1 }, limits: [-3250, -4050, 2250, 650],
        obstacles: obstacles.filter(o => o.name !== 'the coastal express').concat(extra.filter(o => o.name === 'the rocks')),
        gates: [() => false, () => false], limited: () => false, out: () => false, traffic: [{ ...FAST, at: 1200 }, ISLE],
        say: [['Pilot', 'She is all yours, captain, go wherever there is deep water. She is 200 metres long, so think well ahead. The tug stays with us and helps at the stern.']],
        places: [
          [-585, -1560, 480, 'Munkholmen. It was a monastery in the Middle Ages, then a fortress and a prison. Stay well off, it is shallow a long way north of the island.'],
          [-2163, -2822, 420, 'Trondelag Bravo, the oil rig. This is where we load. Keep a hundred metres away from the legs.'],
          [184, -440, 230, 'The Turistkai. In summer the big cruise ships lie here.'],
          [640, -690, 260, 'Pir I on one side, Pir II on the other. The basin between them is narrow and a dead end.'],
          [1086, -1051, 190, 'That is the small light at the end of the breakwater. Behind it are the river mouth and Nyhavna.'],
          [1235, -640, 260, 'Dora II. The Germans meant it to be a submarine bunker, but it was never finished.'],
          [-2180, -320, 260, 'The tank farm at Fagervika. This is where the oil from the rig goes ashore.'],
          [-2400, -860, 260, 'Bunker Oil. Ships come here to fill up, and there is nearly always a tanker lying alongside.'],
          [2130, -1900, 330, 'Those cliffs are Østmarkneset. It is deep right up to the foot of them.'],
          [-1500, -3300, 700, 'Out on the open fjord. It runs about 130 kilometres inland, the third longest in Norway.'],
        ] });
      const R = ROUTES.roamship; add('roambox', { ...R, ship: undefined, places: R.places.map(p => p[0] === RIG.x ? [...p.slice(0, 3), 'Trondelag Bravo, the oil rig. The tankers load here. Keep a hundred metres away from the legs.'] : p) });
      const own = { 640: 'Pir I, our own quay. Push her off with the thrusters at bow and stern, then go ahead. She needs no tug.', '-2163': 'Trondelag Bravo, the oil rig. Nothing for us to fetch there. Keep a hundred metres away from the legs.' };
      add('roamnord', { ...R, ship: 'nordlys', craft: NORDLYS, start: { x: express.x, z: express.z, psi: express.psi }, places: R.places.map(p => own[p[0]] ? [...p.slice(0, 3), own[p[0]]] : p),
        say: [['Chief mate', 'The gangway is in and the ropes are off, captain. She has thrusters at the bow and the stern, so she needs no tug. She does 18 knots, but takes a while to stop.']] });
      const guest = { 184: 'The Turistkai. This is where the cruise ships lie, and she is one of the longest that ever did.', '-2163': 'Trondelag Bravo, the oil rig. A sight for the passengers, but keep a hundred metres away from the legs.' };
      add('roamapex', { ...R, ship: 'apex', craft: APEX, start: { x: -1500, z: -3300, psi: 1.5 }, places: R.places.map(p => guest[p[0]] ? [...p.slice(0, 3), guest[p[0]]] : p),
        say: [['Staff captain', 'Celebrity Apex is all yours, captain: 306 metres and three thousand guests. Four thrusters in the bow and propellers aft that turn right round, so she needs no tug. But she is heavy, so think far ahead.']] }); }
    /* The tourist boat, in your hands: the same water and bridges as the tug, but with a pier to reach and passengers who want a smooth ride. */
    add('shuttle', { boat: BOAT, goal: true, rest: true, start: { x: -110.9, z: 320.4, psi: 2.918 }, track: [...ISLE.path.slice(0, -5), [-428, -1562], [-452, -1577], [-480.1, -1565.7]], berth: { x: -480.1, z: -1565.7, dir: -0.3835, near: 75, tol: 6, name: 'Munkholmen' }, tugWait: { x: 20, z: -560, psi: 0, side: 1 },
      obstacles: ROUTES.tug.obstacles, limits: ROUTES.tug.limits, lifts, dry, rubble, piles, places: [], gates: [() => false, () => false], steps: [s => s.z < 290, s => s.z < 30], limited: s => s.z > 30, out: () => false, traffic: [{ ...FAST, at: 1500 }],
      say: [
        ['Deckhand', 'Everybody is aboard and the ropes are off. Go astern (S) and back straight out from the pontoon. The square is right in front of us.'],
        ['Deckhand', `Now swing her round and head north, into the narrow cut under the low bridge. She turns best with some way on. Go gently in there, the passengers like it smooth.`],
        ['Deckhand', 'Open water. Look out for the fast ferry, it crosses right here. Then give her full ahead, all ten knots of it: Munkholmen is straight ahead, a bit west of north.'],
        ['Deckhand', 'That is the pier. Take the way off her and come in along the south side.'],
      ] });

    /* The other way round: she lies at the Turistkai with the wind pressing her onto it, and has to get out to where the pilot leaves her. `leave` is that spot, instead of a berth to reach. */
    const T6 = [[166, -453.6], [92, -533], [80, -640], [110, -860], [200, -1250], [350, -1900], [450, -2650]];
    add('leave', { ship: 'apex', craft: APEX, start: { x: 165.3, z: -454.3, psi: 0.749 }, rest: true, track: T6, dolphins, leave: { x: 450, z: -2650, r: 170, name: 'the open fjord' }, berth: { ...ROUTES.turist.berth }, tugWait: ROUTES.turist.tugWait,
      obstacles: ROUTES.roamapex.obstacles, limited: s => s.z > -1050 && s.phase > 0, traffic: [{ ...FAST, at: 1500 }, ISLE],
      gates: [s => docking(s).off > 105, s => s.z < -1050],
      say: [
        ['Staff captain', 'All guests are aboard and the ropes are in, captain. The wind blows straight onto the pier and holds us there. Push off with both thrusters, bow and stern together, before you touch the engine.'],
        ['Pilot', 'Well clear. Now swing the bow to port, towards the fjord. Pir I and its rocks are to starboard, and the wind wants to put you on them, so keep to the west.'],
        ['Pilot', 'You are out of the port, so there is no speed limit any more. Keep the shoal at Munkholmen to port and steer for the marked spot out on the fjord, where I leave you.'],
      ] });

    /* The last trip of the day from Munkholmen, with the waves of a storm behind her. The fast ferry stays in port. */
    add('lastboat', { boat: BOAT, goal: true, rest: true, rough: true, start: { x: -480.1, z: -1565.7, psi: 1.187 }, track: [[-480.1, -1565.7], [-452, -1577], [-425, -1562], [-390, -1480], ...ISLE.path.slice(0, -6).reverse()], berth: { x: -109.6, z: 321, dir: 1.3206, near: 40, tol: 5, name: 'Ravnkloa' }, tugWait: { x: 20, z: -560, psi: 0, side: 1 },
      obstacles: ROUTES.tug.obstacles, limits: ROUTES.tug.limits, lifts, dry, rubble, piles, places: [], gates: [() => false, () => false], steps: [s => s.z > -1380, s => s.z > -330], limited: s => s.z > 30, out: () => false, traffic: [],
      say: [
        ['Deckhand', 'That was everybody, the island is empty. Go ahead and turn south at once, stern to the waves. If they catch her from the side, the passengers are thrown about.'],
        ['Deckhand', 'Keep the waves behind us and hold her straight, they push her stern around. The fast ferry stays in port today. Make for the gap in the breakwater, a little east of south.'],
        ['Deckhand', `It is calmer in here. Slow down to ${SPEED_LIMIT} knots, go in through the gap, under the low bridge and down the cut to Ravnkloa.`],
        ['Deckhand', 'There is our pontoon, on the port side. Take the way off her and come in softly.'],
      ] });

    /* Fog so thick that the bow is hardly in sight: past the fast ferry, round the breakwater and in behind Pir II, by the map and by ear. */
    const T7 = [[-1130, -2050], [-920, -1480], [-700, -1040], [-300, -960], [120, -1000], [600, -1100], [900, -1230], [1060, -1240], [1160, -1150], [1160, -1030], [1080, -930], [985, -850], [934.8, -763]];
    add('blind', { ship: 'nordlys', craft: NORDLYS, start: { x: -1130, z: -2050, psi: 2.79 }, track: T7, berth: { x: 934.8, z: -763, dir: 0.196 - Math.PI / 2, wall: 11.1, near: 60, tol: 16, name: 'Pir II' },
      obstacles: ROUTES.roamnord.obstacles, tugWait: { x: 0, z: 0, psi: 0, side: 1 }, horns: true,
      gates: [left(T7, 2500), left(T7, 640)], limited: left(T7, 2300), traffic: [{ ...FAST, at: 700 }, ISLE],
      say: [
        ['Trondheim Port', 'Nordlys, this is the thickest fog of the year. Pir I is taken, so we have a berth for you at Pir II. Steer by the map: follow the dashed line and leave both red buoys to port.'],
        ['Chief mate', `Slow down to ${SPEED_LIMIT} knots. The fast ferry and the Munkholmen boat cross here. We cannot see them, so watch the map and listen for their horns.`],
        ['Chief mate', 'Go in between the green buoy and the red one, round the end of the breakwater, and turn to starboard. Pir II will be on our starboard side. Dead slow now.'],
      ] });
  }

  /* Explore: what can be chosen. Each place has a start [x, z, heading] for every boat that has room there; the container ship is as big as the tanker and starts where she does, Nordlys lies closer to the quay. */
  const EXPLORE = {
    boats: [['tug', 'Tugboat', 'Quick, and at home everywhere', 'tug'], ['boat', 'Munkholmen shuttle', 'Slow, but fits under the low bridge', 'roamboat'], ['tanker', 'Oil tanker', '200 metres long, needs deep water', 'roamship'], ['container', 'Container ship', '200 metres long, needs deep water', 'roambox', 'tanker'], ['nordlys', 'MS Nordlys', 'The coastal express, 122 metres', 'roamnord'], ['apex', 'Celebrity Apex', 'Cruise ship, 306 metres long', 'roamapex']],
    times: [['sunrise', 'Morning'], ['midday', 'Noon'], ['aurora', 'Night', 'With northern lights']],
    weathers: [['clear', 'Clear sky', '', { wind: 4, gust: 0.15, swell: 0.6 }], ['fog', 'Fog', 'Steer by the map', { wind: 2, gust: 0.1, swell: 0.25 }], ['storm', 'STORM', 'Enormous waves', { wind: 24, gust: 0.3, swell: 8, lee: 0.45 }]],
    places: [
      ['pir1', 'Pir I', 1, { tug: [640, -690, 0.28], boat: [640, -690, 0.28], tanker: [606.9, -598, 0.283], nordlys: [618.2, -687.4, 0.1392], apex: [620.1, -625.4, 0.283] }], ['pir2', 'Pir II', 1, { tug: [909, -690, 0], boat: [909, -690, 0], tanker: [951.5, -748, 0.196], nordlys: [931.3, -752.0, 0.196] }],
      ['dora1', 'Dora I', 1, { tug: [1440, -560, -0.2], boat: [1440, -560, -0.2], tanker: [1412, -560, -0.197], nordlys: [1393.4, -556.3, -0.197] }], ['dora2', 'Dora II', 1, { tug: [1210, -690, -0.2], boat: [1210, -690, -0.2], tanker: [1163, -625.1, 0.433], nordlys: [1157.3, -627.7, 0.433] }],
      ['turistkai', 'Turistkai', 1, { tug: [184, -470, -0.8], boat: [184, -470, -0.8], tanker: [171.7, -451, 0.749], nordlys: [176.3, -446.7, 0.749], apex: [166, -453.6, 0.749] }], ['fagervika', 'Fagervika', 1, { tug: [-2180, -320, 0], boat: [-2180, -320, 0], tanker: [-2197, -321, -0.096], nordlys: [-2204.6, -320.3, -0.096], apex: [-2192, -321.5, -0.096] }],
      ['ladehammeren', 'Ladehammeren', 1, { tug: [1370, -1240, -0.6], boat: [1370, -1240, -0.6], tanker: [1300, -1330, -0.6], nordlys: [1300.0, -1330.0, -0.6], apex: [1300, -1330, -0.6] }], ['ladekaia', 'Ladekaia', 1, { tug: [2566, -2256, 0], boat: [2566, -2256, 0] }],
      ['ravnkloa', 'Ravnkloa', 1, { tug: [-106, 300, 0.785], boat: [-110.9, 320.4, 2.918] }], ['ila', 'Ila', 1, { tug: [-1660, 475, -1], boat: [-1660, 475, -1] }],
      ['munkholmen', 'Munkholmen', 0, { tug: [-430, -1545, 0.6], boat: [-480.1, -1565.7, 1.187], tanker: [-1050, -1700, 2.5], nordlys: [-1050.0, -1700.0, 2.5], apex: [-1050, -1700, 2.5] }], ['rig', 'Oil rig', 0, { tug: [-2163, -2740, 2.8], boat: [-2163, -2740, 2.8], tanker: [-2230, -3010, 1.5], nordlys: [-2230.0, -3010.0, 1.5], apex: [-2230, -3010, 1.5] }],
      ['fjord', 'Anywhere', 0, null],
    ],
  };
  /** Somewhere out on the fjord with plenty of water all round; the same `seed` gives the same spot. */
  function adrift(seed) {
    let q = seed * 2147483647 % 2147483647 | 0 || 1; const R = () => (q = q * 48271 % 2147483647) / 2147483647, T = ROUTES.roamship;
    for (let i = 0; i < 400; i++) { const x = -2700 + R() * 4500, z = -3800 + R() * 2500, near = o => x > o.box[0] - 260 && x < o.box[2] + 260 && z > o.box[1] - 260 && z < o.box[3] + 260; if (!T.obstacles.some(near) && !T.shoals.some(near)) return [x, z, R() * 6.283]; }
    return [-1500, -3300, 1.5];
  }
  /** What a trip is made of: `trip` is { boat, time, weather, place, seed }. */
  function outing(base, trip) {
    const of = (l, id) => l.find(q => q[0] === id) || l[0], B = of(EXPLORE.boats, trip.boat), W = of(EXPLORE.weathers, trip.weather), at = EXPLORE.places.find(p => p[0] === trip.place)?.[3], p = at?.[B[4] || B[0]] || adrift(trip.seed ?? 0.5);
    return { route: ROUTES[B[3]], level: { ...base, ...W[3], route: B[3], sky: of(EXPLORE.times, trip.time)[0] + (W[0] === 'clear' ? '' : '+' + W[0]) }, start: { x: p[0], z: p[1], psi: p[2] } };
  }

  function create(levelIndex, trip) {
    for (const o of [...stirred]) moor(o);
    const out = trip && outing(LEVELS[levelIndex], trip), level = out ? out.level : LEVELS[levelIndex], route = out ? out.route : ROUTES[level.route];
    return {
      levelIndex, level, route,
      ...route.start, u: 3.8, v: 0, r: 0,
      order: 3, rpm: 0.65, rudderOrder: 0, rudder: 0, bow: 0, tug: 0,
      t: 0, hull: 100, buoysHit: {}, buoys: route.buoys.map(([x, z]) => ({ x, z, vx: 0, vz: 0, hx: 0, hz: 0, wx: 0, wz: 0, dip: 0, quiet: 0 })), speeding: 0, maxTouch: 0, firstHit: null,
      phase: 0, moor: 0, status: 'sailing', reason: '',
      traffic: route.traffic.map(f => placeMover({ at: f.kind === 'launch' && trip?.place === 'ravnkloa' ? 1000 : f.at, dir: f.dir, speed: 0, wait: f.wait || 0 }, f)),
      wind: { x: 0, z: 0, speed: level.wind }, events: [], hitCool: 0,
      ...(route.boat ? { order: 2, rpm: 0.45, u: 5, lifts: route.lifts.map(() => 0) } : {}), adrift: {}, ...(route.rest ? { order: 0, rpm: 0, u: 0 } : {}), ...(out ? { ...out.start, trip, order: 0, rpm: 0, u: 0, phase: route.boat ? 0 : 1 } : {}),
    };
  }

  const hasTug = s => s.phase >= 1 || !!shipOf(s).own;      // or a stern thruster of her own
  const speedKn = s => Math.hypot(s.u, s.v) * KN;

  function windAt(level, t) {
    const g = 1 + level.gust * (Math.sin(t * 0.31) * 0.6 + Math.sin(t * 0.83 + 1) * 0.4);
    const to = (level.from + 180 + Math.sin(t * 0.11) * 8) * Math.PI / 180, sp = level.wind * g;
    return { x: Math.sin(to) * sp, z: -Math.cos(to) * sp, speed: sp };
  }

  /** Hull, propeller, rudder, thruster, tug and wind. No collisions. h is in ship seconds. */
  function dynamics(s, h) {
    if (s.route.boat) return tugDynamics(s, h);
    const target = RPM[s.order];
    s.rpm += clamp(target - s.rpm, -0.12 * h, 0.12 * h);
    const dr = 3.5 * Math.PI / 180 * h;
    s.rudder += clamp(s.rudderOrder - s.rudder, -dr, dr);

    const { u, v, r, rpm } = s, C = shipOf(s), UM = C.top;
    const sin = Math.sin(s.psi), cos = Math.cos(s.psi);
    const thrust = rpm * Math.abs(rpm) * UM * UM * (C.full ? 1 + (C.full * C.full - 1) * clamp((rpm - 0.7) / 0.3, 0, 1) : 1) * (rpm < 0 ? 0.6 : 1) / C.drag;
    const wash = rpm > 0 ? 0.5 * rpm * rpm * UM * UM : 0;            // propeller stream over the rudder
    const flow = 0.7 * u * Math.abs(u) + wash;
    const fb = C.bow * s.bow / (1 + (u / 1.6) ** 2);                 // bow thruster fades with speed
    const ft = hasTug(s) ? C.stern * s.tug / (1 + (u / C.fade) ** 2) : 0;
    const w = s.wind, sp = Math.hypot(w.x, w.z) * (s.level.lee || 1);
    const wf = (w.x * sin - w.z * cos) * sp, ws = (w.x * cos + w.z * sin) * sp;

    const du = thrust - u * Math.abs(u) / C.drag - 0.003 * u + v * r + C.wind[0] * wf;
    const dv = -u * r + fb + ft + C.wind[1] * ws - v * Math.abs(v) / C.slip - Math.abs(u) * v / 25 - 0.004 * v;
    const da = C.helm * flow * Math.sin(s.rudder)
      + (fb * C.arm[0] - ft * C.arm[1]) / C.k + C.wind[2] * ws
      + (rpm < 0 ? C.walk * rpm * rpm : 0)                            // prop walk going astern
      - r * (C.hold * Math.abs(u) + 0.01 + Math.abs(r));
    s.u += du * h; s.v += dv * h; s.r += da * h;
    if (s.t) {                                                       // swell shoves the ship about outside; not in predictions
      const k = s.level.swell * clamp((s.z - s.route.sea[0]) / (s.route.sea[1] - s.route.sea[0]), 0, 1);
      s.r += k * 1.6e-4 * Math.sin(s.t * 0.7) * h; s.v += k * 0.012 * Math.sin(s.t * 0.55 + 1) * h;
    }

    // tidal stream
    const cur = s.route.flow(s.x, s.z), ck = s.level.current;
    s.x += (s.u * sin + s.v * cos + cur[0] * ck) * h;
    s.z += (-s.u * cos + s.v * sin + cur[1] * ck) * h;
    s.psi += s.r * h;
  }

  /** The tug under your own hands. Her propellers turn right round, so she steers from a standstill and pushes herself sideways. */
  function tugDynamics(s, h) {
    const T = s.route.boat, { u, v, r } = s, sin = Math.sin(s.psi), cos = Math.cos(s.psi);
    s.rpm += clamp(RPM[s.order] - s.rpm, -0.6 * h, 0.6 * h);
    s.rudder += clamp(s.rudderOrder - s.rudder, -1.2 * h, 1.2 * h);
    const want = (T.speed || T.top) * s.rpm * (s.rpm < 0 ? 0.45 : 1), helm = s.rudder / 0.611, fade = 1 / (1 + (u / 5) ** 2);
    /* A rudder only bites on moving water: with the helm hard over she follows a circle of `ring` metres radius, wider at high speed, so slow
       boats turn slowly. The propeller's stream (`wash`) gives a small kick from standstill, the thrusters (`turn`) swing her on the spot. */
    const turn = helm * ((u < 0 ? 0.6 : 1) * u / T.ring / (1 + (u / 17) ** 2) + T.wash * Math.max(0, s.rpm) * fade) + (s.bow - s.tug) * T.turn * fade;
    s.u += (clamp((want - u) * 0.4, -1.6, 1.5) + 0.35 * v * r) * h;
    s.v += (-u * r + (s.bow + s.tug) * 1.3 * (T.side || 1) * fade - v * (1.1 + 0.25 * Math.abs(v))) * h;
    s.r += (turn - r) * Math.min(1, 0.7 * h);
    if (s.t && s.level.swell > 2) {                                  // big seas slow her down and throw her about
      const k = s.level.swell * clamp((s.z - s.route.sea[0]) / (s.route.sea[1] - s.route.sea[0]), 0, 1); s.u -= Math.max(0, s.u) * k * 0.006 * h; s.r += k * (s.route.rough ? 0.008 : 0.0035) * Math.sin(s.t * 0.9) * h; s.v += k * 0.05 * Math.sin(s.t * 0.7 + 1) * h; s.u += k * 0.05 * Math.sin(s.t * 1.1 + 2) * h; }
    const x0 = s.x, z0 = s.z, cur = s.route.flow(s.x, s.z), ck = s.level.current;
    s.x += (s.u * sin + s.v * cos + cur[0] * ck) * h; s.z += (-s.u * cos + s.v * sin + cur[1] * ck) * h; s.psi += s.r * h; if (s.t) shallows(s, h, x0, z0);      // a prediction (no clock) does not feel the bottom
  }

  /* The bed of the Nidelva where it is shallow, as height above the water. Flat rocks and gravel are ellipses [x, z, half length, half
     width, turned, top, gravel?]; along the banks lies a strip of gravel right up to the wall. South of the Old Town Bridge there are 2 m at most; before Elgeseter bridge a shoal lies right across.
     nidaros.js builds the bed and chart.js prints it from the same numbers. */
  const FLATS = [
    { box: [255, 982, 410, 1249], along: [[322, 1062], [336, 1178]], rocks: [[359, 1124, 17, 12, 0.5, 1.15], [347, 1112, 10, 7, 0.9, 0.75], [368, 1139, 11, 7, 0.9, 0.7], [352, 1096, 10, 5, 1.9, 0.6], [374, 1117, 15, 14, 0.7, 0.62, 1], [385, 1152, 34, 10, 1.45, 0.5, 1]] },
    { box: [-75, 1355, 169.5, 1540], along: [[56, 1454], [-12, 1462]], rocks: [[31, 1452, 17, 9, 0.15, 0.95], [9, 1460, 15, 10, 0.35, 0.8], [-13, 1467, 13, 5, 0.25, 0.6], [2, 1443, 4, 2.5, 0.6, 0.35], [24, 1470, 5, 2.5, 0.2, 0.3], [44, 1437, 4, 2, 0.4, 0.25]] },
    { box: [169.5, 1249, 425, 1540], rocks: [] }];
  /** Metres to the nearest bank, for the shallow stretches only. */
  function shoreAt(F, x, z) {
    if (!F.edges) { F.edges = []; const [x0, z0, x1, z1] = F.box; for (const l of root.TRONDHEIM.land) for (const q of l) { const P = decode(q); P.forEach((a, i) => { const c = P[(i + 1) % P.length]; if (Math.max(a[0], c[0]) > x0 - 15 && Math.min(a[0], c[0]) < x1 + 15 && Math.max(a[1], c[1]) > z0 - 15 && Math.min(a[1], c[1]) < z1 + 15) F.edges.push([a, c[0] - a[0], c[1] - a[1]]); }); } }
    let d = 1e9; for (const [a, ex, ez] of F.edges) { const t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez + 1e-9), 0, 1); d = Math.min(d, Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z)); } return d;
  }
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function bed(x, z) {
    const i = FLATS.findIndex(({ box: b }) => x >= b[0] && x < b[2] && z >= b[1] && z < b[3]); if (i < 0) return -9;
    const ends = i > 1 ? 0 : i ? smooth(165, 105, x) * smooth(-75, -46, x) : smooth(1000, 1040, z) * (1 - smooth(1200, 1250, z)), side = i === 1 ? smooth(-75, -46, x) : i ? 1 : smooth(982, 990, z); let y = i ? -9 + (7 + 1.3 * smooth(100, 60, x)) * ends : -9 + 7 * ends;
    const near = !i && x < 330 ? 1 - smooth(1015, 1060, z) : 0;                             // steeper beside the opening of the Old Town Bridge, or nobody could use it
    const w = (1 - 0.75 * near) * (5 + 1.6 * Math.sin(x * 0.11 + z * 0.07) + 1.1 * Math.sin(z * 0.19 - x * 0.05)) * (x > 330 ? 0.2 + 0.8 * smooth(1044, 1056, z) : 1), d = shoreAt(FLATS[i], x, z); if (d < 60) y = Math.max(y, -9 + (9 + (d < w ? 0.55 * (1 - (d / w) ** 3) : (w - d) * (0.22 + 0.6 * near))) * side);
    for (const [cx, cz, a, b, turn, top] of FLATS[i].rocks) { const c = Math.cos(turn), n = Math.sin(turn), u = ((x - cx) * c + (z - cz) * n) / a, v = (-(x - cx) * n + (z - cz) * c) / b, r = Math.hypot(u, v); y = Math.max(y, r < 1 ? top * (1 - r ** 4) : (1 - r) * Math.min(a, b) * 0.2); }
    return y;
  }
  /** The tug over the shallows: she draws a metre and a half. Little water slows her down, too little stops her, and she can always go back the way she came. */
  const DRAUGHT = 1.5, under = (x, z, psi) => { let c = 9, at = 0; for (const f of [-8, -3, 3, 9]) { const q = -bed(x + f * Math.sin(psi), z - f * Math.cos(psi)) - DRAUGHT; if (q < c) { c = q; at = f; } } return [c, at]; };
  function shallows(s, h, x0, z0) {
    s.warned = Math.max(0, (s.warned || 0) - h); const [c, f] = under(s.x, s.z, s.psi); if (c >= 1) { s.touching = 0; return; }
    if (!s.warned) s.events.push({ type: 'shallow', at: s.x < 200 ? 1 : 0 }); s.warned = 60;
    if (c > 0) { const q = 1 - Math.min(1, 0.32 * (1 - c) * h); s.u *= q; s.v *= q; s.touching = Math.max(0, (s.touching || 0) - h); return; }
    const sin = Math.sin(s.psi), cos = Math.cos(s.psi), px = s.x + f * sin, pz = s.z - f * cos, gx = bed(px + 1, pz) - bed(px - 1, pz), gz = bed(px, pz + 1) - bed(px, pz - 1), g = Math.hypot(gx, gz) || 1, up = ((s.u * sin + s.v * cos) * gx + (-s.u * cos + s.v * sin) * gz) / g;
    if (!s.touching && Math.hypot(s.u, s.v) > 0.4) s.events.push({ type: 'grounded', at: s.x < 200 ? 1 : 0, force: Math.hypot(s.u, s.v) }); s.touching = 8;
    if (up > 0) { const q = Math.exp(-(1.5 + 8 * -c) * h); s.u *= q; s.v *= q; s.r *= q; if (c < -0.25 && under(x0, z0, s.psi)[0] > c) { s.x = x0; s.z = z0; } }
    const slip = Math.min(0.5, -c * 1.5) * h; s.x -= gx / g * slip; s.z -= gz / g * slip;
  }

  function overlap(A, B, all) {                                      // SAT; normal points from B to A. `all` collects every way out
    let best = null;
    for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let nx = (b[1] - a[1]) / d, nz = -(b[0] - a[0]) / d;
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (const p of A) { const q = p[0] * nx + p[1] * nz; a0 = Math.min(a0, q); a1 = Math.max(a1, q); }
      for (const p of B) { const q = p[0] * nx + p[1] * nz; b0 = Math.min(b0, q); b1 = Math.max(b1, q); }
      if (a1 <= b0 || b1 <= a0) return null;
      const plus = b1 - a0, minus = a1 - b0;
      let depth = plus;
      if (minus < plus) { depth = minus; nx = -nx; nz = -nz; }
      if (all) all.push({ nx, nz, depth });
      if (!best || depth < best.depth) best = { nx, nz, depth };
    }
    return best;
  }
  function inside(p, P) {
    let sign = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      const c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      if (Math.abs(c) < 1e-9) continue;
      if (sign && Math.sign(c) !== sign) return false;
      sign = Math.sign(c);
    }
    return true;
  }

  /* Everything that floats can be pushed. LOOSE lists the obstacles that are boats; `s.adrift[id]` is where such a boat is, and how she moves, once something has touched her.
   * Two boats that meet share the blow by weight, exactly as two real ones would: both are pushed, both turn. Ships with proper ropes (`hold`) are pulled back to their quay. */
  const LOOSE = [], stirred = new Set(), tonnes = (L, B) => 0.17 * L * B * B, gyr = (L, B) => (L * L + B * B) / 14;
  function loose(ob, { x, z, psi, L, B, m, hold, tall }) { ob.craft = { id: LOOSE.length, x, z, psi, L, B, m: m || tonnes(L, B), k: gyr(L, B), hold, tall, poly: ob.poly, box: ob.box }; LOOSE.push(ob); return ob.craft; }
  const craftAt = (x, z) => LOOSE.find(o => Math.abs(o.craft.x - x) < 0.5 && Math.abs(o.craft.z - z) < 0.5)?.craft;
  function moor(ob) { ob.poly = ob.craft.poly; ob.box = ob.craft.box; stirred.delete(ob); }
  function shift(ob, a) {                                            // the outline follows the boat
    const c = ob.craft, t = a.psi - c.psi, co = Math.cos(t), si = Math.sin(t), b = [1e9, 1e9, -1e9, -1e9]; stirred.add(ob);
    ob.poly = c.poly.map(([x, z]) => { const u = x - c.x, v = z - c.z, X = a.x + u * co - v * si, Z = a.z + u * si + v * co; b[0] = Math.min(b[0], X); b[1] = Math.min(b[1], Z); b[2] = Math.max(b[2], X); b[3] = Math.max(b[3], Z); return [X, Z]; }); ob.box = b;
  }
  const stir = (s, ob) => { const c = ob.craft, a = s.adrift[c.id] ||= { x: c.x, z: c.z, psi: c.psi, vx: 0, vz: 0, r: 0 }; a.still = false; a.m = c.m; a.k = c.k; return a; };
  const meet = (A, B, w) => { const l = A.filter(p => inside(p, B)).concat(B.filter(p => inside(p, A))), n = l.length; return n ? [l.reduce((t, p) => t + p[0], 0) / n, l.reduce((t, p) => t + p[1], 0) / n] : A.reduce((m, p) => p[0] * w.nx + p[1] * w.nz < m[0] * w.nx + m[1] * w.nz ? p : m); };
  /** The blow between two bodies { x, z, vx, vz, r, m, k } that touch at `c`; `b` may be nothing, for a quay. Gives the speed they met at. */
  function knock(a, b, c, nx, nz, e = 0.25) {
    const ax = c[0] - a.x, az = c[1] - a.z, bx = b ? c[0] - b.x : 0, bz = b ? c[1] - b.z : 0, px = a.vx - a.r * az - (b ? b.vx - b.r * bz : 0), pz = a.vz + a.r * ax - (b ? b.vz + b.r * bx : 0), vn = px * nx + pz * nz, vt = pz * nx - px * nz; if (vn >= 0) return 0;
    const an = ax * nz - az * nx, at = ax * nx + az * nz, bn = bx * nz - bz * nx, bt = bx * nx + bz * nz, one = 1 / a.m + (b ? 1 / b.m : 0), j = -(1 + e) * vn / (one + an * an / a.m / a.k + (b ? bn * bn / b.m / b.k : 0)), f = clamp(-vt / (one + at * at / a.m / a.k + (b ? bt * bt / b.m / b.k : 0)), -0.2 * j, 0.2 * j);
    a.vx += (j * nx - f * nz) / a.m; a.vz += (j * nz + f * nx) / a.m; a.r += (j * an + f * at) / a.m / a.k; if (b) { b.vx -= (j * nx - f * nz) / b.m; b.vz -= (j * nz + f * nx) / b.m; b.r -= (j * bn + f * bt) / b.m / b.k; } return -vn;
  }
  /** Your ship against another one, moored (`ob`) or under way (`b`, with her outline): nobody is damaged, both are pushed. */
  function strike(s, ob, b) {
    const boat = s.route.boat, mine = boat || shipOf(s), hull = mine.hull, H = hullAt(s.x, s.z, s.psi, hull), w = overlap(H, ob.poly); if (!w) return;
    const jam = b ? false : s.adrift[ob.craft.id]?.jam > 0; b = b || stir(s, ob); const sin = Math.sin(s.psi), cos = Math.cos(s.psi), { L, B } = mine, me = { x: s.x, z: s.z, vx: s.u * sin + s.v * cos, vz: -s.u * cos + s.v * sin, r: s.r, m: tonnes(L, B), k: gyr(L, B) };
    const { nx, nz } = w, c = meet(H, ob.poly, w), d = Math.min(w.depth, 0.8), q = jam ? 0 : me.m / (me.m + b.m); s.x += nx * d * (1 - q); s.z += nz * d * (1 - q); b.x -= nx * d * q; b.z -= nz * d * q;
    const hit = knock(me, b, c, nx, nz); if (jam) knock(me, null, c, nx, nz, 0);                                      // squeezed against a quay she cannot give way any more
    s.u = me.vx * sin - me.vz * cos; s.v = me.vx * cos + me.vz * sin; s.r = clamp(me.r, -0.5, 0.5); b.r = clamp(b.r, -0.5, 0.5); if (ob.craft && !b.path) shift(ob, b);
    if (s.hitCool <= 0 && hit > (boat ? 0.3 : 0.05)) { s.events.push({ type: hit > (boat ? 1.5 : 0.3) ? 'hit' : 'touch', name: ob.name, force: Math.min(hit, 3), soft: true, x: c[0], z: c[1] }); s.hitCool = 1.5; }
  }
  /** Boats that have been pushed: the water brakes them, far more sideways than ahead; they bump into quays and into each other. */
  function drift(s, h) {
    for (const id in s.adrift) {
      const a = s.adrift[id], ob = LOOSE[id], c = ob?.craft; if (!c) continue; if (a.still) { if (!stirred.has(ob)) shift(ob, a); continue; }
      a.m = c.m; a.k = c.k; a.jam = Math.max(0, (a.jam || 0) - 1); const sin = Math.sin(a.psi), cos = Math.cos(a.psi); let u = a.vx * sin - a.vz * cos, v = a.vx * cos + a.vz * sin; const big = Math.sqrt(10 / c.L);      // the bigger she is, the longer she keeps going
      u *= Math.exp(-(0.05 + 0.05 * Math.abs(u)) * big * h); v *= Math.exp(-(0.14 + 0.35 * Math.abs(v)) * big * h); a.r *= Math.exp(-(0.16 + 1.2 * Math.abs(a.r)) * big * h); a.vx = u * sin + v * cos; a.vz = -u * cos + v * sin; a.heel = (a.heel || 0) + ((v * 0.1 - (a.heel || 0)) * Math.min(1, h));
      if (c.hold) { const t = Math.sin(a.psi - c.psi); a.vx += ((c.x - a.x) * 0.05 - a.vx * 0.22) * h; a.vz += ((c.z - a.z) * 0.05 - a.vz * 0.22) * h; a.r += (-t * 0.05 - a.r * 0.25) * h; }
      a.x += a.vx * h; a.z += a.vz * h; a.psi += a.r * h; shift(ob, a);
      const near = o => o !== ob && a.x > o.box[0] - c.L && a.x < o.box[2] + c.L && a.z > o.box[1] - c.L && a.z < o.box[3] + c.L && ob.box[0] < o.box[2] && ob.box[2] > o.box[0] && ob.box[1] < o.box[3] && ob.box[3] > o.box[1];
      for (const o of s.route.obstacles) {
        if (!near(o) || o.lift !== undefined && s.lifts?.[o.lift] > 0.8 || o.low && !c.tall) continue; const w = overlap(ob.poly, o.poly); if (!w) continue; const p = meet(ob.poly, o.poly, w);
        if (o.craft) { if (w.depth < 0.03) continue; const b = stir(s, o), q = b.m / (a.m + b.m), d = Math.min(w.depth, 0.5); a.x += w.nx * d * q; a.z += w.nz * d * q; b.x -= w.nx * d * (1 - q); b.z -= w.nz * d * (1 - q); if (knock(a, b, p, w.nx, w.nz) > 0.02 && b.jam) a.jam = 3; shift(o, b); shift(ob, a); }
        else { const d = Math.min(w.depth, 0.5); a.x += w.nx * d; a.z += w.nz * d; if (knock(a, null, p, w.nx, w.nz, 0.15)) a.jam = 3; shift(ob, a); }
      }
      s.traffic.forEach((m, i) => { if (Math.hypot(m.x - a.x, m.z - a.z) > 70 + c.L) return; const M = moverPoly(s, i), w = overlap(ob.poly, M); if (!w) return; const b = underWay(s, m, i); a.x += w.nx * Math.min(w.depth, 0.8); a.z += w.nz * Math.min(w.depth, 0.8); knock(a, b, meet(ob.poly, M, w), w.nx, w.nz); shift(ob, a); });
      const away = c.hold ? Math.hypot(a.x - c.x, a.z - c.z) + Math.abs(a.psi - c.psi) * 20 : 0; a.still = Math.hypot(a.vx, a.vz) < 0.015 && Math.abs(a.r) < 0.0015 && away < 0.12 && !a.jam;
    }
  }
  /** Channel buoys: twelve tonnes of steel on a chain. A hull shoves them aside, they lean over, scrape along her side, and swing back up; the chain brings them home. A small boat feels the blow.
   *  In s.buoys: place, speed, lean (hx, hz) with its speed (wx, wz), and how deep the chain has pulled it. */
  const BUOY = { r: 2.87, m: 12, slack: 7, chain: 30 };
  function buoys(s, h, dt) {
    const mine = s.route.boat || shipOf(s), sin = Math.sin(s.psi), cos = Math.cos(s.psi); let H = null;
    s.buoys.forEach((b, i) => {
      const [bx, bz] = s.route.buoys[i], close = Math.hypot(b.x - s.x, b.z - s.z) < mine.L / 2 + 30; if (!close && !b.awake) return; b.awake = true; b.quiet -= dt;
      const dx = b.x - bx, dz = b.z - bz, d = Math.hypot(dx, dz), pull = 0.012 * d + Math.max(0, d - BUOY.slack) * 0.05, sp = Math.hypot(b.vx, b.vz), brake = Math.exp(-(0.12 + 0.22 * sp) * h);
      if (d > 0.01) { b.vx -= dx / d * pull * h; b.vz -= dz / d * pull * h; } b.vx *= brake; b.vz *= brake;
      let tx = b.vx * 0.05, tz = b.vz * 0.05; if (d > BUOY.slack) { const k = Math.min(0.3, (d - BUOY.slack) * 0.02) / d; tx += dx * k; tz += dz * k; }      // the chain holds its foot, so the top leans out
      if (close) {
        H = H || hullAt(s.x, s.z, s.psi, mine.hull); const side = (b.x - s.x) * cos + (b.z - s.z) * sin, ahead = (b.x - s.x) * sin - (b.z - s.z) * cos;
        let gap = 1e9, px = 0, pz = 0; H.forEach((p, k) => { const q = H[(k + 1) % H.length], ex = q[0] - p[0], ez = q[1] - p[1], t = clamp(((b.x - p[0]) * ex + (b.z - p[1]) * ez) / (ex * ex + ez * ez), 0, 1), x = p[0] + ex * t, z = p[1] + ez * t, g = Math.hypot(b.x - x, b.z - z); if (g < gap) { gap = g; px = x; pz = z; } });
        const within = inside([b.x, b.z], H), out = within ? -gap : gap; if (b.under && out > BUOY.r + 0.5) b.under = false; else if (!b.under && d > BUOY.chain && out < BUOY.r) b.under = true;      // out of chain: it goes under her and comes up behind
        if (ahead > 0 && s.u > 0 && out < BUOY.r + 8) { const k = 0.16 * s.u * Math.exp(-Math.max(0, out - BUOY.r) / 4) * clamp(1 - Math.abs(side) / (mine.B * 0.75), 0, 1) * h * (side < 0 ? -1 : 1); b.vx += cos * k; b.vz += sin * k; }      // the water her bow pushes aside
        if (!b.under && out < BUOY.r) {
          let nx = (within ? b.x - px : px - b.x) / (gap || 1), nz = (within ? b.z - pz : pz - b.z) / (gap || 1); if (gap < 1e-6) { nx = -cos; nz = -sin; }      // from the buoy to her side
          b.x -= nx * (BUOY.r - out); b.z -= nz * (BUOY.r - out);
          const me = { x: s.x, z: s.z, vx: s.u * sin + s.v * cos, vz: -s.u * cos + s.v * sin, r: s.r, m: tonnes(mine.L, mine.B), k: gyr(mine.L, mine.B) }, was = [me.vx, me.vz], body = { x: b.x, z: b.z, vx: b.vx, vz: b.vz, r: 0, m: BUOY.m, k: 1e6 }, hit = knock(me, body, [px, pz], nx, nz, 0.3);
          b.vx = body.vx; b.vz = body.vz; s.u = me.vx * sin - me.vz * cos; s.v = me.vx * cos + me.vz * sin; s.r = me.r; tx -= nx * 0.22; tz -= nz * 0.22; const w = Math.min(hit * 0.3, 1.9); b.wx -= nx * w; b.wz -= nz * w;
          if (hit > 0.08 && b.quiet <= 0) {
            const jolt = Math.hypot(me.vx - was[0], me.vz - was[1]); s.buoysHit[i] = true; s.events.push({ type: 'buoy', force: hit, jolt, x: px, z: pz });
            if (s.route.goal) { s.hull = Math.max(0, s.hull - Math.min(20, 9 * jolt * jolt)); if (s.hull <= 0) lose(s, 'The passengers have had enough of being thrown about, and want their money back.'); }
          }
          b.quiet = 5;
        }
      } else b.under = false;
      b.x += b.vx * h; b.z += b.vz * h;
      b.wx += ((tx - b.hx) * 3.6 - b.wx * 0.55) * dt; b.wz += ((tz - b.hz) * 3.6 - b.wz * 0.55) * dt; b.hx += b.wx * dt; b.hz += b.wz * dt; const lean = Math.hypot(b.hx, b.hz); if (lean > 1.1) { b.hx *= 1.1 / lean; b.hz *= 1.1 / lean; b.wx *= 0.5; b.wz *= 0.5; }
      b.dip += ((b.under ? 9 : Math.min(1.6, Math.max(0, d - 12) * 0.1)) - b.dip) * Math.min(1, dt * 3);
      if (!close && d < 0.15 && sp < 0.02 && lean < 0.01 && Math.hypot(b.wx, b.wz) < 0.01) Object.assign(b, { x: bx, z: bz, vx: 0, vz: 0, hx: 0, hz: 0, wx: 0, wz: 0, dip: 0, awake: false });
    });
  }
  /** A ferry or barge under way, as a body that can be hit. Its skipper steers back to the course afterwards. */
  function underWay(s, m, i) { const { L, B, m: t } = CRAFT[s.route.traffic[i].kind], v = m.speed / TIME_SCALE, o = m.off ||= { x: 0, z: 0, vx: 0, vz: 0, r: 0 }; return { path: true, x: m.x, z: m.z, vx: Math.sin(m.psi) * v + o.vx, vz: -Math.cos(m.psi) * v + o.vz, r: o.r, m: t || tonnes(L, B), k: gyr(L, B) }; }
  function strikeMover(s, m, i, name) {
    const poly = moverPoly(s, i); if (!overlap(hullAt(s.x, s.z, s.psi, (s.route.boat || shipOf(s)).hull), poly)) return;
    const b = underWay(s, m, i), was = { ...b }, o = m.off; strike(s, { name, poly }, b); o.x += b.x - was.x; o.z += b.z - was.z; o.vx += b.vx - was.vx; o.vz += b.vz - was.vz; o.r = clamp(b.r, -0.2, 0.2);
  }

  function collide(s, ob, vel, h) {
    if (ob.craft) return strike(s, ob);
    const K = shipOf(s).k, H = hullAt(s.x, s.z, s.psi, shipOf(s).hull), hit = overlap(H, ob.poly);
    if (!hit) return;
    const { nx, nz, depth } = hit;
    let pts = H.filter(p => inside(p, ob.poly)).concat(ob.poly.filter(p => inside(p, H)));
    if (!pts.length) pts = [H.reduce((m, p) => p[0] * nx + p[1] * nz < m[0] * nx + m[1] * nz ? p : m)];
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    s.x += nx * depth; s.z += nz * depth;

    const sin = Math.sin(s.psi), cos = Math.cos(s.psi);
    let vx = s.u * sin + s.v * cos, vz = -s.u * cos + s.v * sin;
    const rx = cx - s.x, rz = cz - s.z;
    const px = vx - s.r * rz - vel[0], pz = vz + s.r * rx - vel[1];
    const vn = px * nx + pz * nz, vt = px * -nz + pz * nx;
    if (vn < 0) {
      const cr = rx * nz - rz * nx, j = -1.08 * vn / (1 + cr * cr / K);
      const ct = rx * nx + rz * nz, jt = -clamp(vt, -0.25 * j, 0.25 * j) / (1 + ct * ct / K);
      vx += j * nx - jt * nz; vz += j * nz + jt * nx;
      s.r += (j * cr + jt * ct) / K;
      s.u = vx * sin - vz * cos; s.v = vx * cos + vz * sin;
    }
    const impact = Math.max(0, -vn), tol = ob.soft ? 0.28 : 0.08;
    s.maxTouch = Math.max(s.maxTouch, impact);
    const dmg = (impact > tol ? 55 * (impact - tol) ** 2 + 2 : 0) + (ob.soft ? 0 : Math.abs(vt) * 0.6 * h);
    if (!s.route.roam) s.hull = Math.max(0, s.hull - dmg);
    if (impact > tol && s.hitCool <= 0) {
      s.firstHit = s.firstHit || ob.name;
      s.events.push({ type: 'hit', name: ob.name, force: impact, x: cx, z: cz });
      s.hitCool = 1.5;
    } else if (impact > 0.03 && s.hitCool <= 0) {
      s.events.push({ type: 'touch', name: ob.name, force: impact, x: cx, z: cz });
      s.hitCool = 1.5;
    }
    if (s.hull <= 0) lose(s, 'You hit ' + ob.name + ' and the hull gave way.');
  }

  /** The tug against something solid. The shore is made of many pieces: never push her along it into the next piece. Her tyres take the blow. */
  function bump(s, ob, vel) {
    if (ob.craft) return strike(s, ob);
    const H = hullAt(s.x, s.z, s.psi, s.route.boat.hull), ways = []; if (!overlap(H, ob.poly, ways)) return;
    const pts = H.filter(p => inside(p, ob.poly)).concat(ob.poly.filter(p => inside(p, H))), n = pts.length;
    const mid = n && [pts.reduce((a, p) => a + p[0], 0) / n, pts.reduce((a, p) => a + p[1], 0) / n], touch = w => mid || H.reduce((m, p) => p[0] * w.nx + p[1] * w.nz < m[0] * w.nx + m[1] * w.nz ? p : m);
    const free = w => { const c = touch(w), p = [c[0] + w.nx * (w.depth + 0.6), c[1] + w.nz * (w.depth + 0.6)]; return !s.route.obstacles.some(o => o !== ob && o.lift === undefined && !(o.low && s.route.boat.launch) && p[0] > o.box[0] && p[0] < o.box[2] && p[1] > o.box[1] && p[1] < o.box[3] && inside(p, o.poly)); };
    ways.sort((a, b) => a.depth - b.depth); const w = ways.find(q => q.depth < 6 && free(q)) || ways[0], { nx, nz } = w, c = touch(w);
    const out = Math.min(w.depth, 0.8); s.x += nx * out; s.z += nz * out;                   // no more in one step, or she jumps when wedged between piers
    const sin = Math.sin(s.psi), cos = Math.cos(s.psi), rx = c[0] - s.x, rz = c[1] - s.z, K = 66 * SMALL * SMALL;                        // K: her radius of gyration, squared
    let vx = s.u * sin + s.v * cos, vz = -s.u * cos + s.v * sin; const vn = (vx - s.r * rz - vel[0]) * nx + (vz + s.r * rx - vel[1]) * nz; if (vn >= 0) return;
    const cr = rx * nz - rz * nx, j = -1.25 * vn / (1 + cr * cr / K); vx += j * nx; vz += j * nz; s.r = clamp(s.r + j * cr / K, -0.5, 0.5);
    s.u = vx * sin - vz * cos; s.v = vx * cos + vz * sin;
    if (s.route.goal) { if (s.phase === 3) s.maxTouch = Math.max(s.maxTouch, -vn); if (s.hitCool <= 0 && vn < -0.45) { s.hull = Math.max(0, s.hull - Math.min(40, 9 * vn * vn)); if (s.hull <= 0) lose(s, 'The passengers have had enough of being thrown about, and want their money back.'); } }
    if (s.hitCool <= 0 && vn < -0.3) { s.events.push({ type: vn < -1.5 ? 'hit' : 'touch', name: ob.name, force: -vn, x: c[0], z: c[1] }); s.hitCool = 1; }
  }

  /** The bottom: it brakes the ship along the part of the keel that is over the shoal, lifts her back a little and tears at the plates. */
  const KEEL = Array.from({ length: 11 }, (_, i) => -97 + i * 19);
  function ground(s, h, dt) {
    if (!s.route.shoals) return; const half = shipOf(s).L / 2 - 5, keel = KEEL.map(f => f * shipOf(s).L / 200), all = s.route.shoals.filter(({ box: b }) => s.x > b[0] - 500 && s.x < b[2] + 500 && s.z > b[1] - 500 && s.z < b[3] + 500), over = (x, z) => all.reduce((m, q) => Math.max(m, within(q.poly, x, z)), 0), G = all.find(q => keel.some(f => within(q.poly, s.x + f * Math.sin(s.psi), s.z - f * Math.cos(s.psi)))) || all[0];
    const sin = Math.sin(s.psi), cos = Math.cos(s.psi); s.shoalCool = Math.max(0, (s.shoalCool || 0) - dt);
    if (!all.length) { s.aground = 0; return; }
    let load = 0, arm = 0; for (const f of keel) { const w = clamp(over(s.x + f * sin, s.z - f * cos) / 45, 0, 1); load += w; arm += w * f; }
    const v = Math.hypot(s.u, s.v);
    if (!load) {
      if (s.aground) { s.aground = 0; s.stuck = 0; s.events.push({ type: 'afloat' }); }
      const reach = half + 5 + Math.max(0, s.u) * 80, vx = s.u * sin + s.v * cos, vz = -s.u * cos + s.v * sin;                 // the pilot looks a good minute ahead
      if (!s.shoalCool && s.u > 0.5 && [0.35, 0.65, 1].some(k => over(s.x + half * sin + vx / v * (reach - half) * k, s.z - half * cos + vz / v * (reach - half) * k))) { s.shoalCool = 25; s.events.push({ type: 'shoal' }); }
      return;
    }
    if (!s.aground) { s.firstHit = s.firstHit || G.name; s.stuck = 0; s.events.push({ type: 'aground', force: v }); }
    s.aground = load;
    const off = s.rpm * -Math.sign(arm) > 0.3 && s.u * s.rpm > -0.05;      // the engine is pulling her back the way she came
    const brake = Math.min(1, (0.012 + (off ? 0.007 : 0.05) * load) * h / Math.max(v, 1e-6)), back = 0.004 * Math.min(load, 3) * h * -Math.sign(arm);
    if (!s.route.roam) s.hull = Math.max(0, s.hull - v * h * Math.min(load, 4) * 0.22);
    s.u -= s.u * brake; s.v -= s.v * brake; s.r -= clamp(s.r, -0.002 * load * h, 0.002 * load * h); if (off) s.u += back;
    s.stuck = v < 0.12 ? s.stuck + dt : Math.max(0, s.stuck - dt * 2);
    if (s.hull <= 0) lose(s, 'The bottom was torn open on ' + G.name + '.');
    else if (s.stuck > 30 && !s.route.roam) lose(s, 'Hard aground on ' + G.name + '. She will have to wait for salvage tugs and high water.');
  }

  function lose(s, reason) {
    if (s.status !== 'sailing') return;
    s.status = 'lost'; s.reason = reason; s.events.push({ type: 'lost' });
  }

  /** What the docking display on the quay shows. */
  /** The same figures for the small boat, whose fenders and mooring are on another scale. */
  function boatDock(s) {
    const B = s.route.berth, c = Math.cos(B.dir), n = Math.sin(B.dir), dx = s.x - B.x, dz = s.z - B.z, off = -dx * n + dz * c, along = dx * c + dz * n, psi = s.psi - B.dir, side = Math.sin(psi) < 0 ? 1 : -1, sin = Math.sin(psi), cos = Math.cos(psi), w = s.route.boat.B / 2;
    const at = f => ({ d: off + side * w * sin - f * cos + w, closing: -((-s.u * cos + s.v * sin) + s.r * (side * w * cos + f * sin)) }), bow = at(3), stern = at(-8);
    return { bow, stern, along, side, off, ahead: along * side, angle: Math.asin(clamp(Math.cos(psi), -1, 1)) * 180 / Math.PI, near: Math.abs(along) < 90 && off < B.near && off > -4, inBox: Math.abs(along) <= B.tol && Math.max(bow.d, stern.d) < 1.6 && off > -2, slow: Math.hypot(s.u, s.v) < 0.35 && Math.abs(s.r) < 0.03 };
  }
  function docking(s) {
    if (s.route.goal) return boatDock(s);
    const B = s.route.berth, c = Math.cos(B.dir), n = Math.sin(B.dir), dx = s.x - B.x, dz = s.z - B.z, off = -dx * n + dz * c, along = dx * c + dz * n;
    const psi = s.psi - B.dir, side = Math.sin(psi) < 0 ? 1 : -1;     // which side faces the quay
    const sin = Math.sin(psi), cos = Math.cos(psi), { B: wide, side: [fore, aft] } = shipOf(s), half = wide / 2, edge = -half;
    const at = f => ({ d: off + side * half * sin - f * cos - edge,
      closing: -((-s.u * cos + s.v * sin) + s.r * (side * half * cos + f * sin)) });
    const bow = at(fore), stern = at(aft);
    const angle = Math.asin(clamp(Math.cos(psi), -1, 1)) * 180 / Math.PI;
    return { bow, stern, along, angle, side,
      off, ahead: along * side, near: Math.abs(along) < 260 && off < B.near && off > -60,
      inBox: Math.abs(along) <= B.tol && Math.max(bow.d, stern.d) < 6,
      slow: Math.hypot(s.u, s.v) < 0.35 && Math.abs(s.r) < 0.004 };
  }

  /** World position of a point given along the quay and off it (0 is the middle of the berth). */
  function atBerth(route, along, off) { const B = route.berth, c = Math.cos(B.dir), n = Math.sin(B.dir); return [B.x + along * c - off * n, B.z + along * n + off * c]; }

  /* The tug you see. It only looks the part (its force is in `forces` above), but it must keep clear of everything solid.
     Positions here are [starboard, forward] of the ship; the box is the hull grown by the tug's own half length. */
  const BOX = [29.4, 115], ROUND = [33, 119];
  function throughBox(p, q) {
    let t0 = 0, t1 = 1;
    for (let i = 0; i < 2; i++) {
      const d = q[i] - p[i];
      if (Math.abs(d) < 1e-9) { if (Math.abs(p[i]) >= BOX[i]) return false; continue; }
      const a = (-BOX[i] - p[i]) / d, b = (BOX[i] - p[i]) / d; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    }
    return t1 - t0 > 1e-6;
  }
  /** Length and first leg of the shortest way round the ship. */
  function wayRound(p, goal, free, legs = 2) {
    if (!throughBox(p, goal)) { const len = Math.hypot(goal[0] - p[0], goal[1] - p[1]); return { len, cost: len, next: goal }; }
    let best = null;
    if (legs) for (const a of [-1, 1]) for (const f of [-1, 1]) {
      const c = [a * ROUND[0], f * ROUND[1]], d = Math.hypot(c[0] - p[0], c[1] - p[1]); if (d < 0.5 || throughBox(p, c)) continue;
      const rest = wayRound(c, goal, free, legs - 1), cost = rest && d + rest.cost + (free(c) ? 0 : 1000);
      if (rest && (!best || cost < best.cost)) best = { len: d + rest.len, cost, next: c };
    }
    return best;
  }
  function clearWater(route, x, z, gap) {
    if (route.buoys.some(b => Math.hypot(b[0] - x, b[1] - z) < gap + 3)) return false;
    return route.obstacles.every(({ poly, box }) => {
      if (x < box[0] - gap || x > box[2] + gap || z < box[1] - gap || z > box[3] + gap) return true;
      let within = true, near = 1e9, turn = 0;
      poly.forEach(([ax, az], i) => {
        const [bx, bz] = poly[(i + 1) % poly.length], ex = bx - ax, ez = bz - az, c = ex * (z - az) - ez * (x - ax), t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1);
        if (turn && Math.sign(c) !== turn) within = false; turn = turn || Math.sign(c); near = Math.min(near, Math.hypot(ax + ex * t - x, az + ez * t - z));
      });
      return !within && near > gap;
    });
  }
  function moveTug(tug, s, dt) {
    if (!hasTug(s) || shipOf(s).own) return;
    const sin = Math.sin(s.psi), cos = Math.cos(s.psi), world = ([a, f]) => [s.x + a * cos + f * sin, s.z + a * sin - f * cos], d = docking(s);
    const station = sd => { const push = s.tug * sd < 0; return [sd * (push ? 29.5 : s.tug ? 48 : 39), -76]; }, astern = [0, -128], ok = p => clearWater(s.route, ...world(p), 15);
    let goal;
    if (d.near) { goal = station(tug.side = -d.side); if (!ok(goal)) { const there = station(d.side); goal = s.tug && ok(there) ? there : ok(astern) ? astern : goal; } }   // on the side away from the quay
    else {                                                           // keep to one side; if there is no room, drop astern
      const here = station(tug.side), there = station(-tug.side);
      goal = ok(here) ? here : s.tug && ok(there) ? there : astern;
      if (goal === there) tug.side *= -1;
    }
    const dx = tug.x - s.x, dz = tug.z - s.z, p = [dx * cos + dz * sin, dx * sin - dz * cos];
    const way = goal && wayRound(p, goal, ok) || { len: 0, next: p }, L = Math.hypot(way.next[0] - p[0], way.next[1] - p[1]);
    if (L > 1e-6) { const go = Math.min(L, Math.min(way.len * 1.5, 34) * dt) / L; p[0] += (way.next[0] - p[0]) * go; p[1] += (way.next[1] - p[1]) * go; }
    if (Math.abs(p[0]) < BOX[0] && Math.abs(p[1]) < BOX[1]) {        // the ship has moved on to it: slide out the short way
      if (BOX[0] - Math.abs(p[0]) < BOX[1] - Math.abs(p[1])) p[0] = Math.sign(p[0] || tug.side) * BOX[0]; else p[1] = Math.sign(p[1]) * BOX[1];
    }
    const [x, z] = world(p), mx = x - tug.x, mz = z - tug.z, travelling = way.len > 25 && Math.hypot(mx, mz) > 1e-4;
    const want = travelling ? Math.atan2(mx, -mz) : Math.abs(s.u) > 2.2 && !s.tug ? s.psi : s.psi - Math.sign(p[0] || 1) * Math.PI / 2;
    const off = Math.atan2(Math.sin(want - tug.psi), Math.cos(want - tug.psi));
    tug.x = x; tug.z = z; tug.psi += off * (1 - Math.exp(-dt * 1.8));
  }

  /* Other traffic runs up and down a path: it stops at the ends and gives way. */
  const CRAFT = { ferry: { L: 42, B: 13, m: 150 }, launch: { L: 22, B: 6 } };
  const WAYS = new WeakMap(), BEND = { ferry: 90, launch: 25 };
  /** The way a boat really follows: the corners of `f.path` rounded off, and with `f.loop` a wide turn at the far end so that she comes back without stopping.
      `stops` are the places where she changes between going ahead and astern, and has to turn round on the spot. */
  function wayOf(f) {
    let W = WAYS.get(f.path); if (W) return W;
    const P = f.path, N = P.length - 1, face = i => f.kind === 'launch' && i > N - 3 ? 1 : i < f.astern ? -1 : 0, pts = [P[0]], sides = [], corner = [], put = (p, i) => { pts.push(p); sides.push(face(i)); };      // face: 1 or -1 looks that way whichever way she goes
    for (let i = 1; i < N; i++) {
      const p = P[i], u = [P[i - 1][0] - p[0], P[i - 1][1] - p[1]], w = [P[i + 1][0] - p[0], P[i + 1][1] - p[1]], a = Math.hypot(...u), b = Math.hypot(...w);
      if (face(i - 1) !== face(i)) { put(p, i - 1); corner.push([pts.length - 1, face(i - 1), face(i)]); continue; }
      const bend = Math.PI - Math.acos(clamp((u[0] * w[0] + u[1] * w[1]) / a / b, -1, 1)), t = Math.min(BEND[f.kind] * Math.tan(bend / 2), a * 0.45, b * 0.45), n = Math.max(2, Math.ceil(bend / 0.08));
      const A = [p[0] + u[0] / a * t, p[1] + u[1] / a * t], C = [p[0] + w[0] / b * t, p[1] + w[1] / b * t];
      for (let k = 0; k <= n; k++) { const q = k / n; put([0, 1].map(d => A[d] * (1 - q) ** 2 + 2 * p[d] * q * (1 - q) + C[d] * q * q), i - 1 + (q > 0.5)); }
    }
    put(P[N], N - 1); let turn = 0;
    if (f.loop) {                                                    // out to one side, round the other way, and back onto the same line
      let [x, z] = P[N], h = Math.atan2(P[N][0] - P[N - 1][0], P[N - 1][1] - P[N][1]); const d = 0.08;
      for (const [arc, way] of [[Math.PI / 3, -1], [Math.PI * 5 / 3, 1], [Math.PI / 3, -1]]) { const n = Math.round(arc / d), e = arc / n, c = 2 * f.loop * Math.sin(e / 2); for (let k = 0; k < n; k++) { h += way * e / 2; x += Math.sin(h) * c; z -= Math.cos(h) * c; h += way * e / 2; put([x, z], N - 1); turn += c; } }
    }
    const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const stops = dir => corner.filter(([, a, b]) => (a || dir) !== (b || dir)).map(c => at[c[0]]);
    WAYS.set(f.path, W = { pts, at, sides, len: at[at.length - 1], turn, stops: { 1: stops(1), '-1': stops(-1) } }); return W;
  }
  function placeMover(m, f) {
    const W = wayOf(f); let i = 0; while (i < W.pts.length - 2 && (W.at[i + 1] < m.at || m.dir > 0 && W.at[i + 1] === m.at)) i++;
    const [ax, az] = W.pts[i], L = W.at[i + 1] - W.at[i], ex = (W.pts[i + 1][0] - ax) / L, ez = (W.pts[i + 1][1] - az) / L, run = m.at - W.at[i], sg = W.sides[i] || m.dir, want = Math.atan2(ex * sg, -ez * sg);      // some back away from the quay
    m.x = ax + ex * run; m.z = az + ez * run; m.end = m.at >= W.len - 1e-6; m.psi = m.psi ?? want;
    m.turn = Math.atan2(Math.sin(want - m.psi), Math.cos(want - m.psi)); return m;
  }
  const pathLength = f => wayOf(f).len;
  /** The small Munkholmen boat: slows down at her pontoons, waits for the fast ferry to cross, and for your tug if it is right in her way. */
  function launchSpeed(s, m, f) {
    const all = pathLength(f), spot = (o, g, t, sp) => { const p = trackPoint(wayOf(g).pts, clamp(o.at + o.dir * sp * t, 0, pathLength(g))); return p; };
    let want = Math.min(f.speed, 1.2 + Math.min(m.at, all - m.at) / 3);
    /* the gap between St Olavs Pir and Blåbærstupet is for one at a time: she stays outside while the fast ferry is in it or about to be, and once in it she keeps going */
    const GAP = [-168, 36], off = Math.hypot(m.x - GAP[0], m.z - GAP[1]), nears = p => Math.hypot(p[0] - GAP[0], p[1] - GAP[1]) < off, inGap = off < 50;
    if (off >= 50 && off < 74 && nears(trackPoint(wayOf(f).pts, clamp(m.at + m.dir * 6, 0, all)))) s.traffic.forEach((o, k) => { const g = s.route.traffic[k], w = Math.max(0, o.wait || 0); if (o !== m) for (let t = 0; t < 22; t++) { const p = spot(o, g, Math.max(0, t - w), g.speed); if (Math.hypot(p[0] - GAP[0], p[1] - GAP[1]) < 58) want = 0; } });
    s.traffic.forEach((o, k) => { if (o === m || o.wait > 0 || inGap) return; const g = s.route.traffic[k]; let go = 1e9, stay = 1e9; for (let t = 0; t <= 9; t += 0.5) { const q = spot(o, g, t, g.speed), p = spot(m, f, t, f.speed); go = Math.min(go, Math.hypot(q[0] - p[0], q[1] - p[1])); stay = Math.min(stay, Math.hypot(q[0] - m.x, q[1] - m.z)); } if (go < 34 && stay > go + 1) want = 0; });
    if (s.route.boat) for (const d of [12, 20, 30, 40]) { const p = trackPoint(wayOf(f).pts, clamp(m.at + m.dir * d, 0, all)); if (Math.hypot(s.x - p[0], s.z - p[1]) < 9.5) want = 0; }
    return want;
  }
  function trackPoint(path, run) { let i = 0, L; while ((L = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1])) < run && i < path.length - 2) { run -= L; i++; } return [path[i][0] + (path[i + 1][0] - path[i][0]) * run / L, path[i][1] + (path[i + 1][1] - path[i][1]) * run / L]; }
  function stepTraffic(s, dt) {
    s.traffic.forEach((m, i) => {
      const f = s.route.traffic[i], hx = Math.sin(m.psi), hz = -Math.cos(m.psi), dx = s.x - m.x, dz = s.z - m.z, ahead = dx * hx + dz * hz, beside = Math.abs(dx * hz - dz * hx);
      let want = f.kind === 'launch' ? launchSpeed(s, m, f) : f.speed;
      if (m.wait > 0) { m.wait -= dt; want = 0; }
      if (!(f.kind === 'launch' && s.route.boat) && beside < 130 && ahead > 30 && ahead < 200) want = 0;
      /* she needs time to gather way and to stop, and turns on the spot only when she lies still */
      const W = wayOf(f), stop = W.stops[m.dir].map(q => (q - m.at) * m.dir).filter(d => d > 1e-6).concat(f.loop && m.dir > 0 ? [] : m.dir > 0 ? W.len - m.at : m.at), left = Math.min(...stop, 1e9), swing = m.swing = f.path.length > 2 && Math.abs(m.turn || 0) > (m.swing ? 0.05 : 1.2);
      if (swing) want = 0;
      m.speed += clamp(Math.min(want, 0.12 + Math.sqrt(2 * 1.6 * left)) - m.speed, -5 * dt, 1.8 * dt);
      { const go = Math.min(m.speed * dt, left); m.at += m.dir * go; if (go === left) m.speed = 0; } placeMover(m, f);
      if (f.loop && m.end && m.dir > 0) { m.at = 2 * W.len - W.turn - m.at; m.dir = -1; placeMover(m, f); }
      if (m.end && m.dir > 0 || m.at <= 0 && m.dir < 0) { m.wait = f.dwell ? f.dwell[m.dir > 0 ? 1 : 0] : 8; m.dir *= -1; m.speed = 0; }
      if (m.off) { const o = m.off, h = dt * TIME_SCALE, q = Math.exp(-0.12 * h); o.vx = (o.vx - o.x * 0.006 * h) * q; o.vz = (o.vz - o.z * 0.006 * h) * q; o.r *= Math.exp(-0.35 * h); o.x += o.vx * h; o.z += o.vz * h; m.x += o.x; m.z += o.z; m.psi += o.r * h; }
      if (f.path.length === 2 && !m.off) m.psi += m.turn; else if (!(m.wait > 0)) { const q = clamp(m.turn * (1 - Math.exp(-dt * 3)), -0.3 * dt, 0.3 * dt); m.psi += q; m.turn -= q; }
    });
  }
  function moverPoly(s, i) {
    const m = s.traffic[i], { L, B } = CRAFT[s.route.traffic[i].kind], n = Math.sin(m.psi), c = Math.cos(m.psi);
    return [[-B / 2, -L / 2], [B / 2, -L / 2], [B / 2, L * 0.4], [0, L / 2], [-B / 2, L * 0.4]].map(([a, f]) => [m.x + a * c + f * n, m.z + a * n - f * c]);
  }
  for (const r of Object.values(ROUTES)) {                       // which side of the ship meets the quay, coming in along the track: 1 starboard, -1 port
    const [p, q] = r.track.slice(-2); r.berth.side = r.berth.side || (Math.sin(Math.atan2(q[0] - p[0], p[1] - q[1]) - r.berth.dir) < 0 ? 1 : -1);
  }
  for (const r of Object.values(ROUTES)) for (const o of r.obstacles.concat(r.shoals || [])) { const X = o.poly.map(p => p[0]), Z = o.poly.map(p => p[1]); o.box = [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)]; if (o.own && !o.craft) loose(o, o.own); }

  /** Advance the game by dt seconds of real time (keep dt at 1/30 or less). */
  function step(s, dt) {
    if (s.status !== 'sailing') return;
    const h = dt * TIME_SCALE;
    s.t += dt; s.hitCool -= dt;
    s.wind = windAt(s.level, s.t);
    dynamics(s, h);
    if (s.route.boat) return roam(s, dt);
    ground(s, h, dt);
    stepTraffic(s, dt);

    const far = shipOf(s).L / 2 + 5;
    for (const ob of s.route.obstacles) if (s.x > ob.box[0] - far && s.x < ob.box[2] + far && s.z > ob.box[1] - far && s.z < ob.box[3] + far) collide(s, ob, [0, 0], h);
    s.traffic.forEach((m, i) => { if (Math.hypot(m.x - s.x, m.z - s.z) < far + 65) strikeMover(s, m, i, 'a ' + s.route.traffic[i].kind); });
    drift(s, h); buoys(s, h, dt);
    if (s.status !== 'sailing') return;
    if (s.route.roam) return wander(s, dt);

    if (s.route.limited(s) && speedKn(s) > SPEED_LIMIT + 0.2) {
      if (!s.speeding) s.events.push({ type: 'speeding' });
      s.speeding += dt;
    }
    if (s.route.out(s)) return lose(s, 'You left the pilotage area.');

    const d = docking(s);
    const out = s.route.leave, next = s.phase === 0 && s.route.gates[0](s) ? 1 : s.phase === 1 && s.route.gates[1](s) ? 2 : s.phase === 2 && d.near && !out ? 3 : s.phase;
    if (next !== s.phase) { s.phase = next; s.events.push({ type: 'phase', phase: next }); }

    if (out && s.phase === 2 && Math.hypot(s.x - out.x, s.z - out.z) < out.r) { s.status = 'won'; s.result = score(s, d); s.events.push({ type: 'won' }); return; }

    // Heaving lines are ashore: they take up the last few metres.
    const alongside = !s.route.leave && Math.abs(d.along) <= s.route.berth.tol && Math.max(d.bow.d, d.stern.d) < 12 && Math.min(d.bow.d, d.stern.d) > -5 && Math.hypot(s.u, s.v) < 0.6;
    s.lines = alongside;
    if (alongside) {
      const pull = 0.007 * h;
      s.v += d.side * pull; s.u *= 1 - 0.05 * h;
      s.r -= Math.sin(d.angle * Math.PI / 180) * -d.side * 0.004 * h;
      s.r *= 1 - 0.05 * h;
    }
    if (!out && d.inBox && d.slow && s.order === 0) {
      s.moor += dt / 3.5;
      if (s.moor >= 1) { s.moor = 1; s.status = 'won'; s.result = score(s, d); s.events.push({ type: 'won' }); }
    } else s.moor = Math.max(0, s.moor - dt);
  }

  /** How big the waves are where she is: none in the harbour, all of them out on the fjord. */
  const seas = s => s.level.swell * clamp((s.z - s.route.sea[0]) / (s.route.sea[1] - s.route.sea[0]), 0, 1);

  /** The boat to Munkholmen has somewhere to go: out of the canal at harbour speed, across the fjord, and softly alongside. */
  function shuttle(s, dt) {
    if (s.status !== 'sailing') return; const d = docking(s), h = dt * TIME_SCALE, tol = s.route.berth.tol;
    const [a, b] = s.route.steps, next = s.phase === 0 && a(s) ? 1 : s.phase === 1 && b(s) ? 2 : s.phase === 2 && d.near ? 3 : s.phase; if (next !== s.phase) { s.phase = next; s.events.push({ type: 'phase', phase: next }); }
    if (s.route.limited(s) && speedKn(s) > SPEED_LIMIT + 0.2) s.speeding += dt;
    if (s.route.rough) {                                             // the waves run south: with one of them on her side she rolls, and the passengers suffer
      const k = seas(s) / s.level.swell, side = clamp((Math.abs(Math.sin(s.psi)) - 0.55) / 0.4, 0, 1) * k; s.roll = side;
      if (side > 0.05 && s.t > 6) { s.hull = Math.max(0, s.hull - side * 1.6 * dt); if (side > 0.3 && !((s.rolled = (s.rolled || 0) - dt) > 0)) { s.rolled = 9; s.events.push({ type: 'roll' }); } if (s.hull <= 0) lose(s, 'The waves threw the boat about so badly that the lifeboat had to come and take the passengers off.'); }
    }
    s.lines = Math.abs(d.along) <= tol + 1 && Math.max(d.bow.d, d.stern.d) < 4.5 && Math.min(d.bow.d, d.stern.d) > -1.5 && Math.hypot(s.u, s.v) < 0.9;
    if (s.lines) { s.v += d.side * 0.16 * h; s.u *= 1 - Math.min(1, 0.3 * h); s.r += (d.side * Math.sin(d.angle * Math.PI / 180) * 0.12 - s.r * 0.5) * h; }
    if (d.inBox && d.slow && s.order === 0) { s.moor += dt / 3.5; if (s.moor >= 1) { s.moor = 1; s.status = 'won'; s.result = score(s, d); s.events.push({ type: 'won' }); } } else s.moor = Math.max(0, s.moor - dt);
  }

  /** The edge of the chart and the places somebody has a word about: the same for every boat that goes where it likes. */
  function wander(s, dt) {
    const [x0, z0, x1, z1] = s.route.limits, x = clamp(s.x, x0, x1), z = clamp(s.z, z0, z1);
    if (x !== s.x || z !== s.z) { s.x = x; s.z = z; if (!s.edge) s.events.push({ type: 'edge' }); s.edge = 4; } else s.edge = Math.max(0, (s.edge || 0) - dt);
    s.place = s.route.places.findIndex(([px, pz, d]) => Math.hypot(px - s.x, pz - s.z) < d);
  }

  /** A trip without a goal: nothing to win, nothing to lose. */
  function roam(s, dt) {
    stepTraffic(s, dt);
    for (let i = 0; i < 2; i++) for (const ob of s.route.obstacles) if (s.x > ob.box[0] - 16 && s.x < ob.box[2] + 16 && s.z > ob.box[1] - 16 && s.z < ob.box[3] + 16 && !(s.lifts[ob.lift] > 0.8) && !(ob.low && s.route.boat.launch)) bump(s, ob, [0, 0]);
    s.traffic.forEach((m, i) => { if (Math.hypot(m.x - s.x, m.z - s.z) < 60) strikeMover(s, m, i, s.route.traffic[i].kind === 'ferry' ? 'the fast ferry' : 'the Munkholmen boat'); });
    drift(s, dt * TIME_SCALE); buoys(s, dt * TIME_SCALE, dt); if (s.status !== 'sailing') return;
    wander(s, dt);
    s.route.lifts.forEach((L, i) => {                                                // the bridge keepers see her coming
      if (!L.opens) return; const d = Math.hypot(L.at[0] - s.x, L.at[1] - s.z), was = s.lifts[i], up = d < 200 || was > 0 && d < 240;
      s.lifts[i] = clamp(was + (up ? dt / 4 : -dt / 5), 0, 1); if (up && !was) s.events.push({ type: 'lift' });
    });
    if (s.route.goal) shuttle(s, dt);
  }

  function score(s, d) {
    const time = Math.round(300 * clamp(1 - (s.t - s.level.par) / (s.level.par * 1.5), 0, 1));
    const hull = Math.round(4 * s.hull);
    const touch = Math.round(200 * clamp(1 - (s.maxTouch - 0.12) / 0.5, 0, 1));
    const place = Math.round(100 * clamp(s.route.goal ? 1 - (Math.abs(d.along) - 1.5) / 8 : 1 - (Math.abs(d.along) - 5) / 35, 0, 1));
    const fines = Math.round(Object.keys(s.buoysHit).length * 75 + s.speeding * 4);
    if (s.route.leave) { const quick = Math.round(time * 4 / 3), all = Math.max(0, quick + hull + touch - fines); return { time: quick, hull, touch, place: 0, fines, total: all, stars: all >= 850 ? 3 : all >= 600 ? 2 : 1 }; }
    const total = Math.max(0, time + hull + touch + place - fines);
    return { time, hull, touch, place, fines, total, stars: total >= 850 ? 3 : total >= 600 ? 2 : 1 };
  }

  /** Where the ship will be if nothing changes: poses every `every` ship seconds. */
  /** Where she will be if nobody touches the controls: five places, 20 seconds apart for a ship, 5 for the passenger boat and 3 for the quick tug. */
  function predict(s, every = !s.route.boat ? 20 : s.route.boat.launch ? 5 : 3, seconds = every * 5) {
    const g = { level: s.level, route: s.route, wind: s.wind, phase: s.phase, x: s.x, z: s.z, psi: s.psi, u: s.u, v: s.v, r: s.r,
      order: s.order, rpm: s.rpm, rudder: s.rudder, rudderOrder: s.rudderOrder, bow: s.bow, tug: s.tug };
    const out = [], h = s.route.boat ? 0.25 : 0.5, n = Math.round(seconds / h), k = Math.round(every / h);
    for (let i = 1; i <= n; i++) { dynamics(g, h); if (i % k === 0) out.push([g.x, g.z, g.psi]); }
    return out;
  }

  root.Sim = { CRAFT, wayOf, LOOSE, loose, craftAt, DOCKED, beamOf, boatMass, EXPLORE, TUG, BOAT, FLATS, RIVER, bed, SHOAL, MARINA, ILA, DOCKS, MOUTH, CREEK, within, create, step, predict, docking, atBerth, moveTug, hullAt, moverPoly, stepTraffic, speedKn, hasTug, clamp, decode, trackPos,
    KN, TIME_SCALE, SHIP, HULL, NORDLYS, APEX, shipOf, LEVELS, ROUTES, ORDERS, SPEED_LIMIT, FLEET, RIG };
})(typeof window !== 'undefined' ? window : globalThis);
