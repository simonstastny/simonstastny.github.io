/* Trondheim port: the natural shores of Trondheim, studied in aerial pictures: from the silos under Ladehammeren to the headland past Ladekaia, and from Ila to Bunker Oil.
 * Along these shores the ground is a fine mesh of its own instead of the flat plates and coarse hills of the map. The first half knows nothing of three.js, because sim.js
 * needs the same numbers. d is the distance from the shoreline of the map, in metres, inland positive.
 *
 * A shore has: line (from, to: points on the map's shoreline), back (its inland border), zones (each starts at a point on the shoreline and runs to the next),
 * roads (level across: [half width, how steep the ground may rise beside it on land, points with heights]), flats (yards), knolls and sand. */
/* The scrap yard between Dora I and Dora II was filled in after the map was made, and the head of the pier by the Nidelva is rounder than the map says: put both into the outline of the land. */
(function (D) {
  const P = [], v = D.land[0][0].split(',').map(Number), pack = L => L.map((p, i) => [0, 1].map(k => Math.round(p[k] * 2) - (i ? Math.round(L[i - 1][k] * 2) : 0))).flat().join(','); for (let i = 0, x = 0, z = 0; i < v.length; i += 2) P.push([(x += v[i]) / 2, (z += v[i + 1]) / 2]);
  const k = P.findIndex(p => p[0] === 1296.5 && p[1] === -580.5); if (k < 0) return;
  P.splice(k, 1, [1361, -570], [1365, -625.5], [1310, -652]); const h = P.findIndex(p => p[0] === 1130 && p[1] === -862.5), head = [[1173, -839.5], [1161, -850], [1145, -859.5]]; P.splice(h, 0, ...head);
  /* the little harbour at Ladekaia: without the two narrow tips in its mouth, so that the tug gets in */
  const at = (x, z) => P.findIndex(p => p[0] === x && p[1] === z), e = at(2577.5, -2266), w = at(2562, -2255.5); if (e >= 0 && w === e + 5) { P.splice(w, 3, [2559.5, -2250.5], [2552.3, -2254.1]); P.splice(e, 2, [2581.5, -2258]); }
  D.land[0] = [pack(P), ...D.land[0].slice(1)]; D.solid.push(pack([[1296.5, -580.5], [1310, -652], [1365, -625.5], [1361, -570]]), pack([[1130, -862.5], ...head.slice().reverse(), [1179.5, -830.5]]));
})(typeof window === 'undefined' ? globalThis.TRONDHEIM : window.TRONDHEIM);

(function (root) {
  'use strict';
  /* o: where the water's edge is, w and h: width and height of the foreshore, c: how soon the land behind takes over, lift: how far inland to look for the height of the cliff top, r: how rough */
  const KIND = {
    quay: { o: 0, w: 1, h: 4, c: 12, lift: 0, r: 0 }, stones: { o: -7.5, w: 8, h: 3.9, c: 26, lift: 0, r: 0.25 }, rock: { o: -4, w: 15, h: 4.2, c: 22, lift: 6, r: 1.5 },
    cliff: { o: -3, w: 7, h: 4.5, c: 14, lift: 62, r: 2.6 }, beach: { o: -5, w: 21, h: 2.7, c: 16, lift: 0, r: 0.05 }, cobble: { o: -5, w: 17, h: 2.6, c: 14, lift: 0, r: 0.3 },
  };
  const SHORES = [
    { id: 'lade', st: 3, from: [1304, -818], to: [2869, -2201],
      back: [[1345, -818], [1412, -826], [1462, -900], [1480, -1000], [1560, -1080], [1640, -1130], [1800, -1190], [1910, -1290], [2010, -1390], [2120, -1470], [2230, -1560], [2262, -1700], [2292, -1800], [2335, -1900], [2425, -1960], [2540, -2050], [2700, -2070], [2860, -2100]],
      zones: [['quay', 1304, -818], ['stones', 1285, -911], ['quay', 1370, -1171], ['stones', 1404, -1197], ['rock', 1712, -1318], ['cobble', 1817, -1372], ['rock', 1828, -1436], ['cobble', 1916, -1478], ['beach', 1950, -1478], ['rock', 1974, -1537], ['beach', 2006, -1553], ['rock', 2034, -1577], ['cliff', 2056, -1622], ['quay', 2470, -2218], ['stones', 2598, -2254], ['cobble', 2619.5, -2235.5], ['rock', 2654, -2240]],
      roads: [
        { hw: 6.6, up: 3.2, lift: 26, name: 'orm', pts: [[1382, -850, 8.5], [1370, -855, 7], [1358, -863, 5.6], [1340, -881, 4.7], [1329, -893, 4.6], [1323, -905, 4.6], [1320.5, -920, 4.6], [1319.6, -942, 4.6], [1320, -964, 4.6], [1322.5, -985, 4.6], [1327, -1006, 4.6], [1338, -1031, 4.6], [1352, -1056, 4.6], [1366, -1080, 4.6], [1377, -1101, 4.6], [1382, -1123, 4.6], [1387, -1146, 4.6], [1399, -1165, 4.6], [1412, -1180, 4.6], [1427, -1194, 4.6], [1440, -1206, 4.6]] },
        { hw: 1.9, up: 2.2, lift: 14, name: 'sti', pts: [[1414, -1192, 4.6], [1427, -1200, 4.6], [1443, -1221, 4.6], [1468, -1243, 4.6], [1498, -1261, 4.7], [1528, -1271, 4.8], [1560, -1277, 5], [1598, -1274, 5.2], [1641, -1271, 5.4], [1673, -1270, 5.7], [1704, -1276, 6.1], [1736, -1291, 6.8], [1761, -1317, 7.4], [1795, -1336, 8], [1827, -1351, 8.6], [1859, -1362, 9.2], [1885, -1367, 9.6], [1912, -1376, 9.8], [1934, -1392, 9.6], [1950, -1392, 9.8]] },
        { hw: 1.7, up: 1.2, lift: 0, name: 'sti', pts: [[1955, -1384, 9.8], [1940, -1417, 7.6], [1927, -1445, 5]] },
        { hw: 1.7, up: 1.2, lift: 0, name: 'sti', pts: [[1882, -1452, 3.9], [1899, -1449, 4.3], [1928, -1446, 5], [1956, -1453, 5.4], [1982, -1476, 5.8], [2001, -1494, 6.2], [2016, -1513, 6.4], [2032, -1532, 6.8], [2056, -1551, 8.2], [2083, -1561, 11], [2103, -1560, 13.5], [2139, -1553, 18.5], [2176, -1550, 23.5]] },
        { hw: 1.7, up: 1.4, lift: 4, name: 'sti', pts: [[2850, -2162, 8], [2815, -2172, 8], [2771, -2186, 8.2], [2737, -2199, 8.2], [2700, -2217, 7.6], [2669, -2216, 7.2], [2646, -2214, 6.8], [2628, -2222, 6.1], [2614, -2232, 5.2], [2608, -2248, 4.4]] },
        { hw: 2.4, up: 1.5, lift: 0, name: 'orm', pts: [[2551, -2212, 4.2], [2548, -2196, 6.4], [2553, -2181, 9.4], [2570, -2176, 11.6], [2587, -2177, 12.8], [2601, -2168, 14.4], [2608, -2149, 16.8], [2605, -2126, 19.6]] },
      ],
      flats: [{ y: 4.6, up: 3, pts: [[1318, -953], [1335, -953], [1335, -915], [1318, -915]] }, { y: 4.6, up: 3, pts: [[1322, -977], [1332, -977], [1333, -985], [1323, -985]] }, { y: 4.6, up: 3.4, pts: [[1412, -1184], [1452, -1186], [1474, -1200], [1500, -1212], [1524, -1230], [1553, -1252], [1551, -1268], [1500, -1254], [1468, -1236], [1440, -1210]] }, { y: 9.8, up: 1, pts: [[1950, -1384], [1962, -1396], [1984, -1380], [1972, -1366]] }, { y: 4, up: 2.2, pts: [[2478, -2219], [2560, -2205], [2592, -2204], [2611, -2219], [2606, -2246], [2597, -2254], [2560, -2250]] }],
      knolls: [[1880, -1415, 41, 26, 0.35, 14], [1889, -1481, 24, 13, -0.3, 5.2], [1820, -1474, 20, 9, 0.9, 3.4], [1800, -1361, 26, 9, 0.75, 6], [1768, -1345, 18, 8, 0.75, 5], [2000, -1541, 15, 6, 0.6, 4], [2044, -1590, 12, 10, 0, 6], [2696, -2246, 30, 14, 0.1, 6.5], [2646, -2241, 9, 9, 0, 5], [2758, -2240, 26, 12, 0, 5.4], [2150, -1790, 40, 14, 0.95, 24], [2094, -1690, 30, 16, 1.2, 27]],
      sand: [[1905, -1458, 19], [1880, -1457, 11], [1915, -1468, 13], [1964, -1482, 18]],
      far: [[1836, -1432], [2008, -1560]] },
    { id: 'ila', st: 4, from: [-1568, 514], to: [-2650, -1058],
      back: [[-1560, 580], [-1700, 640], [-1900, 680], [-2010, 700], [-2110, 690], [-2200, 640], [-2275, 545], [-2310, 420], [-2350, 280], [-2360, 100], [-2370, -90], [-2425, -250], [-2465, -420], [-2470, -540], [-2560, -610], [-2650, -680], [-2760, -710], [-2850, -790], [-2860, -900], [-2790, -1060]],
      zones: [['quay', -1568, 514], ['beach', -1590, 540], ['stones', -1664, 524], ['quay', -1845, 508], ['stones', -1874, 516], ['cobble', -1886, 515], ['quay', -1924, 512], ['cobble', -1974, 495], ['stones', -2016, 477], ['cobble', -2060, 446], ['stones', -2084, 415], ['cobble', -2166, 366], ['stones', -2190, 330], ['quay', -2174, 49], ['rock', -2171, -34], ['stones', -2196, -78], ['rock', -2238, -122], ['stones', -2258, -145], ['quay', -2230, -289], ['rock', -2291, -354], ['quay', -2314, -400], ['stones', -2311, -433], ['rock', -2288, -544], ['quay', -2299, -640], ['rock', -2572, -792], ['cobble', -2652, -829], ['rock', -2679, -858], ['quay', -2634, -921], ['rock', -2624, -977]],
      roads: [
        { hw: 5, up: 1.5, lift: 8, auto: 1, name: 'fv715', pts: [[-1998, 638], [-2104, 623], [-2136, 608], [-2154, 591], [-2207, 522], [-2227, 488], [-2245, 435], [-2258, 331], [-2284, 262], [-2296, 216], [-2300, 155], [-2291, 27], [-2292, -5], [-2306, -100], [-2328, -152], [-2340, -170], [-2355, -197], [-2361, -217], [-2360, -240], [-2353, -289], [-2354, -320], [-2367, -352], [-2392, -393], [-2403, -422], [-2406, -453], [-2401, -477], [-2384, -525], [-2381, -550], [-2391, -575], [-2418, -609], [-2439, -628], [-2455, -637], [-2511, -658], [-2580, -720], [-2612, -740], [-2660, -763], [-2728, -778], [-2757, -794], [-2790, -824]] },
        { hw: 2.6, up: 1.6, lift: 0, name: 'orm', pts: [[-2189, -44, 4.2], [-2202, -60, 5], [-2221, -73, 6.4], [-2240, -76, 8.4], [-2260, -74, 11], [-2276, -82, 14]] },
        { hw: 3, up: 2.4, lift: 0, name: 'orm', pts: [[-2394, -396, 21.4], [-2387, -404, 20.8], [-2391, -431, 19.6], [-2383.5, -455.5, 17.4], [-2373, -470.5, 14.6], [-2340, -502.5, 7.6]] },
        { hw: 3, up: 2.4, lift: 0, name: 'orm', pts: [[-2404, -454, 27.4], [-2397, -462, 26.4], [-2365.5, -509, 18.2], [-2354.5, -543.5, 13], [-2356.5, -562, 10.4], [-2366.5, -587, 7.4], [-2390, -622, 5], [-2404, -646, 4.3]] },
        { hw: 1.8, up: 1, lift: 0, name: 'sti', pts: [[-1690, 541, 4.8], [-1740, 516, 4.8], [-1800, 512, 4.8], [-1840, 524, 4.8], [-1880, 526, 4.8], [-1925, 524, 4.8], [-1975, 507, 4.8], [-2015, 492, 4.8], [-2058, 470, 5], [-2092, 447, 5], [-2124, 422, 5], [-2172, 390, 5.2], [-2204, 362, 5.6], [-2213, 320, 6], [-2216, 260, 6], [-2222, 205, 5]] },
      ],
      flats: [{ y: 4, up: 1.4, pts: [[-2143, 40], [-2143, -26], [-2190, -34], [-2234, -34], [-2236, 48], [-2180, 48]] }, { y: 4.2, up: 2.6, pts: [[-2240, -150], [-2262, -210], [-2262, -290], [-2298, -352], [-2326, -340], [-2338, -290], [-2324, -210], [-2298, -150]] }, { y: 4.2, up: 2.8, pts: [[-2316, -404], [-2314, -430], [-2338, -434], [-2340, -406]] }, { y: 6, up: 2, pts: [[-2309, -445], [-2300, -530], [-2322, -536], [-2334, -450]] }, { y: 4.2, up: 2.6, pts: [[-2302, -636], [-2352, -664], [-2398, -684], [-2442, -735], [-2502, -760], [-2574, -790], [-2592, -774], [-2570, -742], [-2510, -704], [-2452, -676], [-2412, -648], [-2360, -624], [-2318, -606]] }],
      knolls: [[-2318, -590, 26, 16, 1.4, 8], [-2212, -84, 16, 9, 0.6, 5.4], [-2660, -985, 42, 26, 1.2, 25]], sand: [], far: [[-1590, 535]] },
  ];
  const notch = p => Math.hypot(p[0] - 1395, p[1] + 1207) < 1.6 || Math.hypot(p[0] - 1365, p[1] + 1184) < 1.6;      // the oil platform stands here, outside the quay
  const seg = (x, z, a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))), px = a[0] + ex * t, pz = a[1] + ez * t; return [Math.hypot(x - px, z - pz), t, px, pz]; };
  const near = (L, p) => { let m = 1e9, b = 0; L.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < m) { m = d; b = i; } }); return b; };
  /** The piece of the map's shoreline that belongs to a shore, with the running length and the zone of every point. */
  function trace(S, rings) {
    if (S.line) return S; rings = rings.map(r => r.filter(p => !notch(p))); const O = rings.reduce((v, r) => { const i = near(r, S.from), j = near(r, S.to), d = Math.hypot(r[i][0] - S.from[0], r[i][1] - S.from[1]) + Math.hypot(r[j][0] - S.to[0], r[j][1] - S.to[1]); return d < v[0] ? [d, r, i, j] : v; }, [1e9]);
    const [, r, i, j] = O, N = r.length, back = (j - i + N) % N > N / 2, n = back ? (i - j + N) % N : (j - i + N) % N;
    const L = Array.from({ length: n + 1 }, (_, k) => r[(back ? i - k + N * 2 : i + k) % N]), run = [0]; for (let k = 1; k < L.length; k++) run.push(run[k - 1] + Math.hypot(L[k][0] - L[k - 1][0], L[k][1] - L[k - 1][1]));
    S.line = L; S.run = run; S.edges = new Set(L.map(p => p.join())); S.area = [...L, ...S.back.slice().reverse()];
    const at = (x, z) => { let m = 1e9, s = 0; for (let k = 1; k < L.length; k++) { const q = seg(x, z, L[k - 1], L[k]); if (q[0] < m) { m = q[0]; s = run[k - 1] + (run[k] - run[k - 1]) * q[1]; } } return s; };
    S.marks = S.zones.map(([k, x, z]) => [at(x, z), k]); S.marks[0][0] = -1; return S;
  }
  const zone = (S, s) => { let k = 0; while (k < S.marks.length - 1 && S.marks[k + 1][0] <= s) k++; return k; };
  /** Strips off the shore that a boat runs into: loose stones, ledges, the shallow edge of the beaches. */
  function obstacles(rings, dry) {
    const out = [], NAME = { stones: 'the rocks', rock: 'the rocks', cliff: 'the cliff', beach: 'the beach', cobble: 'the beach' };
    for (const S of SHORES) { trace(S, rings); const L = S.line, dirs = L.map((p, i) => { const a = L[Math.max(0, i - 1)], c = L[Math.min(L.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, n = [(c[1] - a[1]) / l, -(c[0] - a[0]) / l], k = dry(p[0] + n[0] * 2, p[1] + n[1] * 2) ? -1 : 1; return [n[0] * k, n[1] * k]; });
      for (let i = 1; i < L.length; i++) { const k = S.marks[zone(S, (S.run[i - 1] + S.run[i]) / 2)][1]; if (k === 'quay') continue; const w = 1.5 - KIND[k].o, a = L[i - 1], c = L[i], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 0.5) continue; let n = [(c[1] - a[1]) / l, -(c[0] - a[0]) / l]; if (n[0] * (dirs[i - 1][0] + dirs[i][0]) + n[1] * (dirs[i - 1][1] + dirs[i][1]) < 0) n = [-n[0], -n[1]];
        out.push({ name: NAME[k], kind: 'land', soft: k === 'beach' || k === 'cobble', poly: [a, c, [c[0] + n[0] * w, c[1] + n[1] * w], [a[0] + n[0] * w, a[1] + n[1] * w]] }); } }
    return out;
  }

  /* ---------------------------------------------------------------- from here on: the ground itself */
  const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
  const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = ss(0, 1, x - i), v = ss(0, 1, z - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
  /** Slanting ledges, as the bedrock here has them. -1 to 1. */
  const crag = (x, z) => { const u = x * 0.8 + z * 0.6, v = -x * 0.6 + z * 0.8, a = 1 - Math.abs(noise(u / 5, v / 17) * 2 - 1) * 2, b = noise(u / 13 + 7, v / 23) * 2 - 1, c = noise(x / 3.1, z / 3.1) * 2 - 1; return a * 0.45 + b * 0.5 + c * 0.3; };
  const inside = (Q, x, z) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > z) !== (Q[j][1] > z) && x < (Q[j][0] - Q[i][0]) * (z - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) c = !c; return c; };
  let DONE = [];

  /** Works out the ground. `base(x, z)` is the height of the coarse hills of the map. */
  function init(rings, base) {
    DONE = SHORES.map(S => {
      trace(S, rings); const { st, line: L, run, area } = S, xs = area.map(p => p[0]), zs = area.map(p => p[1]), OUT = 15, x0 = Math.floor((Math.min(...xs) - OUT) / st) * st, z0 = Math.floor((Math.min(...zs) - OUT) / st) * st, nx = Math.ceil((Math.max(...xs) + OUT - x0) / st) + 1, nz = Math.ceil((Math.max(...zs) + OUT - z0) / st) + 1, N = nx * nz;
      const d = new Float32Array(N).fill(1e3), s = new Float32Array(N), fx = new Float32Array(N), fz = new Float32Array(N), rim = new Float32Array(N).fill(1e3), inn = new Uint8Array(N), H = new Float32Array(N).fill(NaN), X = i => x0 + i * st, Z = j => z0 + j * st;
      const spread = (a, b, D, f) => { const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - D - x0) / st)), i1 = Math.min(nx - 1, Math.ceil((Math.max(a[0], b[0]) + D - x0) / st)), j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - D - z0) / st)), j1 = Math.min(nz - 1, Math.ceil((Math.max(a[1], b[1]) + D - z0) / st)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * nx + i, seg(X(i), Z(j), a, b)); };
      const fill = (Q, f) => { for (let j = 0; j < nz; j++) { const z = Z(j) + 0.0013, c = []; for (let i = 0, k = Q.length - 1; i < Q.length; k = i++) if ((Q[i][1] > z) !== (Q[k][1] > z)) c.push((Q[k][0] - Q[i][0]) * (z - Q[i][1]) / (Q[k][1] - Q[i][1]) + Q[i][0]); c.sort((a, b) => a - b); for (let q = 0; q + 1 < c.length; q += 2) for (let i = Math.max(0, Math.ceil((c[q] - x0) / st)); i <= Math.min(nx - 1, Math.floor((c[q + 1] - x0) / st)); i++) f(j * nx + i); } };
      for (let k = 1; k < L.length; k++) spread(L[k - 1], L[k], 200, (o, q) => { if (q[0] < d[o]) { d[o] = q[0]; s[o] = run[k - 1] + (run[k] - run[k - 1]) * q[1]; fx[o] = q[2]; fz[o] = q[3]; } });
      fill(area, o => { inn[o] = 1; }); const rest = [L[0], ...S.back, L[L.length - 1]]; for (let k = 1; k < rest.length; k++) spread(rest[k - 1], rest[k], 40, (o, q) => { rim[o] = Math.min(rim[o], q[0]); });
      const dryAll = new Uint8Array(N); for (const r of rings) if (r.some(p => p[0] > x0 && p[0] < X(nx) && p[1] > z0 && p[1] < Z(nz))) fill(r, o => { dryAll[o] = 1; });
      const kinds = new Uint8Array(N), len = run[run.length - 1], M = S.marks, bare = new Uint8Array(N);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const o = j * nx + i, x = X(i), z = Z(j); if (!inn[o]) { if (d[o] > OUT || dryAll[o] || s[o] < 0.5 || s[o] > len - 0.5) continue; d[o] = -d[o]; }
        const k = zone(S, s[o]), K = KIND[M[k][1]]; let e = d[o]; kinds[o] = k;
        /* a soft change from one kind of shore to the next */
        let q = K; { const a = s[o] - M[k][0], b = (M[k + 1] ? M[k + 1][0] : 1e9) - s[o], g = a < b ? k - 1 : k + 1, t = Math.min(a, b); if (t < 9 && M[g] && M[g][1] !== 'quay' && M[k][1] !== 'quay') { const P = KIND[M[g][1]], w = 0.5 + 0.5 * ss(0, 9, t); q = {}; for (const n in K) q[n] = mix(P[n], K[n], w); } }
        let B = Math.max(4, base(x, z)); if (q.lift && e > 0) { const f = q.lift * (1 - ss(20, 75, e)) / (e || 1); B = Math.max(B, base(x + (x - fx[o]) * f, z + (z - fz[o]) * f)); }
        const u = (e - q.o) / q.w; let h = u < 0 ? (e - q.o) * 0.42 : u < 1 ? q.h * (q.r > 1 ? u ** 0.75 : u) : q.h;
        if (e > q.o + q.w) h = mix(q.h, Math.max(q.h, B), ss(q.o + q.w, q.o + q.w + q.c * (q.r > 2 ? 0.7 + 1.5 * noise(x / 26, z / 26) ** 2 : 1), e));
        for (const [cx, cz, a, b, t, top] of S.knolls) { const c = Math.cos(t), n = Math.sin(t), v = Math.hypot(((x - cx) * c + (z - cz) * n) / a, (-(x - cx) * n + (z - cz) * c) / b); if (v < 1) { const y = -1 + (top + 1) * (1 - ss(0.55, 1, v)); if (y > h) { h = y; if (v > 0.45 || top < 9) bare[o] = 1; } } }
        if (q.r) h += crag(x, z) * q.r * (bare[o] || e < q.o + q.w + q.c ? ss(-9, 3, e) : ss(60, 20, e) * 0.4);
        H[o] = h;
      }
      /* roads and yards: level across; the hill beside them is cut as steep as rock stands, and rises to the land behind */
      const rd = new Float32Array(N).fill(1e3), ry = new Float32Array(N), rk = new Int8Array(N).fill(-1);
      S.roads.forEach((R, n) => {
        if (R.auto) { const P = R.pts.map(p => Math.max(4.5, base(p[0], p[1]))); R.pts = R.pts.map((p, i) => [p[0], p[1], (P[Math.max(0, i - 1)] + 2 * P[i] + P[Math.min(P.length - 1, i + 1)]) / 4]); }
        rd.fill(1e3); for (let k = 1; k < R.pts.length; k++) { const a = R.pts[k - 1], b = R.pts[k]; spread(a, b, 60, (o, q) => { if (q[0] < rd[o]) { rd[o] = q[0]; ry[o] = mix(a[2], b[2], q[1]); fx[o] = q[2]; fz[o] = q[3]; } }); }
        for (let o = 0; o < N; o++) { if (rd[o] > 60 || H[o] !== H[o]) continue; const m = rd[o] - R.hw - st * 0.75, y = ry[o]; if (m <= 0 && d[o] > 1) { H[o] = y; bare[o] = 0; rk[o] = n; continue; } if (m <= 0 || rk[o] >= 0) continue; const x = X(o % nx), z = Z(o / nx | 0);
          if (R.lift && m < 45) { const f = R.lift * (1 - ss(12, 45, m)) / rd[o], B = base(x + (x - fx[o]) * f, z + (z - fz[o]) * f); if (d[o] > 20) H[o] = Math.max(H[o], B); }
          const cap = y + m * R.up * (0.8 + 0.45 * noise(x / 9, z / 9)), low = y - 0.1 - m * 0.55; if (H[o] > cap) H[o] = cap + (R.up > 2 ? crag(x, z) * Math.min(1.6, m * 0.35) : 0); if (H[o] < low && d[o] > 6) H[o] = low; }
      });
      for (const F of S.flats) { const Q = F.pts, bx = [Math.min(...Q.map(p => p[0])), Math.min(...Q.map(p => p[1])), Math.max(...Q.map(p => p[0])), Math.max(...Q.map(p => p[1]))]; for (let j = Math.max(0, Math.floor((bx[1] - 40 - z0) / st)); j <= Math.min(nz - 1, (bx[3] + 40 - z0) / st); j++) for (let i = Math.max(0, Math.floor((bx[0] - 40 - x0) / st)); i <= Math.min(nx - 1, (bx[2] + 40 - x0) / st); i++) { const o = j * nx + i, x = X(i), z = Z(j); if (H[o] !== H[o]) continue; let m = 1e9; Q.forEach((p, k) => { m = Math.min(m, seg(x, z, p, Q[(k + 1) % Q.length])[0]); }); if (inside(Q, x, z) || m < st * 0.75) { if (d[o] > 0) { H[o] = F.y; bare[o] = 0; } } else { const c = F.y + (m - st * 0.75) * F.up * (0.8 + 0.45 * noise(x / 9, z / 9)); if (H[o] > c && rk[o] < 0) H[o] = c + (F.up > 2 ? crag(x, z) * Math.min(1.5, (c - F.y) * 0.3) : 0); if (d[o] > 6 && H[o] < F.y - m * 0.6) H[o] = F.y - m * 0.6; } } }
      /* at the inland border it meets the coarse hills */
      for (let o = 0; o < N; o++) if (H[o] === H[o] && d[o] > 0 && rim[o] < 30) { const x = X(o % nx), z = Z(o / nx | 0); H[o] = mix(Math.max(4, base(x, z)), H[o], ss(2, 30, rim[o])); }
      /* whatever is steeper than earth can lie is rock */
      for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = j * nx + i, a = H[o - 1], b = H[o + 1], c = H[o - nx], e = H[o + nx]; if (a === a && b === b && c === c && e === e && rk[o] < 0 && Math.max(Math.hypot(b - a, e - c) / 2, Math.abs(H[o] - a), Math.abs(H[o] - b), Math.abs(H[o] - c), Math.abs(H[o] - e)) / st > 0.95) bare[o] = 2; }
      return { S, st, x0, z0, nx, nz, H, d, s, kinds, bare, rk, inn };
    });
  }
  const find = (x, z) => { for (const G of DONE) { const u = (x - G.x0) / G.st, v = (z - G.z0) / G.st, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= G.nx - 1 || j >= G.nz - 1) continue; const o = j * G.nx + i, q = [o, o + 1, o + G.nx, o + G.nx + 1]; if (q.every(e => G.H[e] === G.H[e])) return { G, o, q, a: u - i, b: v - j }; } return null; };
  /** Height of the ground, or null away from these shores. */
  function height(x, z) { const f = find(x, z); if (!f) return null; const { G: { H }, q, a, b } = f; return b > a ? H[q[0]] + b * (H[q[2]] - H[q[0]]) + a * (H[q[3]] - H[q[2]]) : H[q[0]] + a * (H[q[1]] - H[q[0]]) + b * (H[q[3]] - H[q[1]]); }
  const steep = (x, z) => { const a = height(x - 2, z), b = height(x + 2, z), c = height(x, z - 2), e = height(x, z + 2); return a === null || b === null || c === null || e === null ? 0 : Math.hypot(b - a, e - c) / 4; };
  /** No trees or cars here: bare rock, sand, roads and steep faces. */
  function open(x, z) { const f = find(x, z); if (!f) return false; const { G, o } = f, k = G.S.marks[G.kinds[o]][1]; return G.rk[o] >= 0 || G.bare[o] === 2 || G.bare[o] === 1 && steep(x, z) > 0.5 || G.d[o] < (k === 'quay' ? 9 : KIND[k].o + KIND[k].w + 3) || steep(x, z) > 1.25 || G.S.sand.some(q => Math.hypot(x - q[0], z - q[1]) < q[2]) || G.S.flats.some(F => inside(F.pts, x, z)); }
  /** Here lies one of the roads that these shores already draw. */
  const road = (x, z) => { const f = find(x, z); return !!f && f.q.some(o => f.G.rk[o] >= 0 && f.G.S.roads[f.G.rk[o]].name !== 'sti'); };
  /** What kind of shore this edge of the map's shoreline is, or undefined where these shores have no say. */
  const kind = (a, c) => { for (const S of SHORES) { if (!S.edges || !S.edges.has(a.join()) || !S.edges.has(c.join())) continue; const i = S.line.findIndex(p => p[0] === a[0] && p[1] === a[1]), j = S.line.findIndex(p => p[0] === c[0] && p[1] === c[1]); if (Math.abs(i - j) === 1) return S.marks[zone(S, (S.run[i] + S.run[j]) / 2)][1]; } };
  /** Cells of the map that this ground replaces: `all` also counts the edge of the quays, where the flat plate of the map stays. */
  function cells(f, all) { for (const G of DONE) { const { nx, nz, H, d, st } = G, ok = o => H[o] === H[o] && (all || !quayEdge(G, o)); for (let j = 1; j < nz - 2; j++) for (let i = 1; i < nx - 2; i++) { const o = j * nx + i; if (ok(o) && ok(o + 1) && ok(o + nx) && ok(o + nx + 1) && ok(o - 1) && ok(o - nx) && ok(o + 2) && ok(o + 2 * nx)) f(G.x0 + i * st, G.z0 + j * st, st); } } }
  const quayEdge = (G, o) => G.S.marks[G.kinds[o]][1] === 'quay' && G.d[o] < 3.5;

  /** Draws the ground, the boulders and the roads. `tex` is the painted map. */
  function build(P, b, { tex, uvs, face }) {
    const T = THREE, S = Mat.SURF, G0 = P.group, stones = [], C = new T.Color(), R = Models.rng(63.45 * 100 | 0);
    const TONE = { stones: '#7d776a', rock: '#a29e92', cliff: '#96948c', beach: '#d0bd97', cobble: '#9b9284', quay: '#948f84' }, WET = { beach: '#a08e6c', cobble: '#67645a' };
    const flat = Mat.lit(new T.MeshLambertMaterial({ map: tex, side: T.DoubleSide }), S.ground), hard = Mat.lit(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 'rock'), soft = Mat.lit(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), S.ground);
    for (const G of DONE) {
      const { nx, nz, H, d, st, kinds, bare, rk } = G, tiles = new Map(), W = G.S, hard0 = o => bare[o] === 1 || W.marks[kinds[o]][1] !== 'quay' && d[o] < 14;
      const pt = o => { const i = o % nx, j = o / nx | 0, k = hard0(o) && rk[o] < 0 ? st * 0.34 : 0; return [G.x0 + i * st + (hash(i, j) * 2 - 1) * k, H[o], G.z0 + j * st + (hash(j + 9, i) * 2 - 1) * k]; };
      const nor = o => { const l = o - 1, r = o + 1, u = o - nx, w = o + nx, g = (a, c, e) => { const p = H[a] === H[a] ? H[a] : H[e], q = H[c] === H[c] ? H[c] : H[e]; return p - q; }, x = g(l, r, o), z = g(u, w, o), y = 2 * st, L = Math.hypot(x, y, z); return [x / L, y / L, z / L]; };
      for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const o = j * nx + i, q = [o, o + nx, o + nx + 1, o + 1]; if (q.some(e => H[e] !== H[e] || quayEdge(G, e))) continue; if (q.every(e => H[e] < -3.2)) continue;
        const key = Math.floor(i * st / 330) + ',' + Math.floor(j * st / 330); let t = tiles.get(key); if (!t) tiles.set(key, t = { g: [], n: [], h: [], c: [], e: [], f: [] });
        for (const tri of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
          const p = tri.map(pt), a = p[0], v = p[1], w = p[2], nn = [(v[1] - a[1]) * (w[2] - a[2]) - (v[2] - a[2]) * (w[1] - a[1]), (v[2] - a[2]) * (w[0] - a[0]) - (v[0] - a[0]) * (w[2] - a[2]), (v[0] - a[0]) * (w[1] - a[1]) - (v[1] - a[1]) * (w[0] - a[0])], ny = Math.abs(nn[1]) / Math.hypot(...nn), e = (d[tri[0]] + d[tri[1]] + d[tri[2]]) / 3, y = (a[1] + v[1] + w[1]) / 3, kind = W.marks[kinds[tri[0]]][1], K = KIND[kind], cx = (a[0] + v[0] + w[0]) / 3, cz = (a[2] + v[2] + w[2]) / 3;
          const road = tri.some(c => rk[c] >= 0), knob = q.filter(c => bare[c] === 1).length > 2, scarp = q.filter(c => bare[c] === 2).length > 1, sandy = y < 4.4 && W.sand.some(c => Math.hypot(cx - c[0], cz - c[1]) < c[2] * (0.8 + 0.4 * noise(cx / 6, cz / 6))) && ny > 0.8, shoreline = kind !== 'quay' && e < K.o + K.w + (K.r > 1 ? 5 : 2) * noise(cx / 8, cz / 8);
          if (sandy || shoreline && (kind === 'beach' || kind === 'cobble') && !knob) { const kd = sandy ? 'beach' : kind; C.set(TONE[kd]).lerp(C.clone().set(WET[kd]), ss(1.1, 0.25, y)).multiplyScalar(0.93 + 0.14 * hash(o, tri[1])); for (const c of p) { t.e.push(...c); t.f.push(C.r, C.g, C.b); } }
          else if (!(road && ny > 0.8) && (shoreline || scarp || ny < 0.66 || knob && (ny < 0.93 || hash(o, 5) < 0.45))) { const kd = shoreline || kind === 'cliff' ? kind : 'cliff'; C.set(TONE[kd] || TONE.cliff).multiplyScalar(0.82 + 0.34 * hash(tri[0], tri[2])); if (ny > 0.8 && y > 5 && hash(tri[1], 3) < 0.4) C.lerp(C.clone().set('#8a8a52'), 0.7); for (const c of p) { t.h.push(...c); t.c.push(C.r, C.g, C.b); } }
          else tri.forEach((c, m) => { t.g.push(...p[m]); t.n.push(...nor(c)); });
        } }
      for (const t of tiles.values()) for (const [pos, m, k] of [[t.g, flat, 'n'], [t.h, hard, 'c'], [t.e, soft, 'f']]) { if (!pos.length) continue; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); if (k === 'n') { g.setAttribute('normal', new T.Float32BufferAttribute(t.n, 3)); uvs(g); } else { g.setAttribute('color', new T.Float32BufferAttribute(t[k], 3)); g.computeVertexNormals(); } const o = new T.Mesh(g, m); o.receiveShadow = true; o.castShadow = m === hard; G0.add(o); }

      /* boulders: a thick bank on the made slopes, scattered ones on beaches and at the foot of the rocks */
      const L = W.line, at = (x, z) => height(x, z); for (let i = 1; i < L.length; i++) { const a = L[i - 1], c = L[i], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 0.3) continue; const e = [(c[0] - a[0]) / l, (c[1] - a[1]) / l], probe = find((a[0] + c[0]) / 2 - e[1] * 5, (a[1] + c[1]) / 2 + e[0] * 5), sg = probe && probe.G.d[probe.o] > 0 ? -1 : 1, n = [-e[1] * sg, e[0] * sg];      // n: out to sea
        for (let t = 0; t < l; t += 1.75) { const kind = W.marks[zone(W, W.run[i - 1] + t)][1]; if (kind === 'quay') continue; const rows = kind === 'stones' ? 6 : kind === 'cobble' ? 3 : kind === 'beach' ? 0.25 : 1.3; for (let k = 0; k < rows; k++) { if (rows < 1 && R() > rows || rows % 1 && k > 0 && R() > 0.3) continue; const w = kind === 'stones' ? -0.6 + k * 1.45 + R() * 0.8 : kind === 'cobble' ? 5 - R() * 17 : 3 - R() * 8, m = t + R() * 1.7, x = a[0] + e[0] * m + n[0] * w, z = a[1] + e[1] * m + n[1] * w, y = at(x, z); if (y === null || y < -1.6 || y > 4.6) continue; const s = kind === 'stones' ? 0.85 + R() * 0.75 : kind === 'cobble' ? 0.2 + R() ** 3 * 0.8 : 0.5 + R() ** 2 * 1.6; stones.push([x, y + s * 0.15, z, s, y]); } } }

      /* the roads themselves: asphalt or gravel, a little above the ground */
      for (const Q of W.roads) { if (Q.name === 'orm' && W.id === 'lade' && Q === W.roads[0]) continue; const c = new T.CatmullRomCurve3(Q.pts.map(p => new T.Vector3(p[0], p[2], p[1])), false, 'centripetal'), n = Math.ceil(c.getLength() / 5), p = c.getSpacedPoints(n), w = Q.hw, col = Q.name === 'sti' ? '#b8ac96' : Q.name === 'fv715' ? '#6f7072' : '#8d8a84'; b.surf(S.ground); const off = p.map((q, i) => { const a = p[Math.max(0, i - 1)], e = p[Math.min(n, i + 1)], l = Math.hypot(e.x - a.x, e.z - a.z); return u => [q.x - (e.z - a.z) / l * u, Math.max(q.y, height(q.x, q.z) ?? 0) + 0.1, q.z + (e.x - a.x) / l * u]; });
        for (let i = 1; i <= n; i++) { face(b, [off[i - 1](-w), off[i](-w), off[i](w), off[i - 1](w)], col); if (Q.name === 'fv715' && i % 3) { const u = v => k => { const q = off[k](v); q[1] += 0.03; return q; }; face(b, [u(-0.09)(i - 1), u(-0.09)(i), u(0.09)(i), u(0.09)(i - 1)], '#d9d7cc'); } } }
    }
    const m = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), Mat.lit(new T.MeshLambertMaterial({ color: '#fff' }), 'rock'), stones.length), M = new T.Matrix4(), q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), Z = new T.Vector3();
    stones.forEach(([x, y, z, k, h], i) => { m.setMatrixAt(i, M.compose(V.set(x, y, z), q.setFromEuler(E.set(R() * 6, R() * 6, R() * 6)), Z.set(k * 1.25, k * 0.8, k))); m.setColorAt(i, C.set((h < 0.6 ? ['#5d5c50', '#66645a', '#4f5248'] : ['#a59d8c', '#969184', '#b3aa98', '#858279'])[Math.floor(R() * (h < 0.6 ? 3 : 4))])); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); G0.add(m); build.stones = stones.length;
  }
  root.Coast = { SHORES, KIND, trace, obstacles, init, height, open, road, kind, cells, notch, build, steep };
})(typeof window !== 'undefined' ? window : globalThis);
