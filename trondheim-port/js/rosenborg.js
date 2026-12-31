/* Trondheim port: Rosenborgbassenget, the marina among the flats at Nedre Elvehavn, from an aerial picture: narrow blocks that stand end-on to the water, the round house by the river
 * with its green roof, the garden between the blocks on the south side, the wooden steps at the inner end, and the jetties with their boats.
 * Where jetties and boats lie is in `Sim.MARINA`, because the tug can hit them. */
(function () {
  'use strict';
  const S = Mat.SURF, { rng } = Models, Y = 4, F = 3.15;
  const CREAM = '#dcc8ab', SLATE = '#7b8b9a', WHITE = '#dfe0dc', ORANGE = '#b06f49', BRICK = '#9a5a42', DARK = '#7a4a3c', ROOF = '#a3a8b0', ROUND = 3025, GARDEN = 3035;
  /* number of the house in the map data: walls below, walls of the upper floors, floors, how many of them are upper ones, roof garden */
  const BLOCKS = {
    3015: [CREAM, SLATE, 8, 3], 3019: [CREAM, SLATE, 8, 3], 3045: [CREAM, SLATE, 8, 2], 3051: [CREAM, SLATE, 8, 2], 3038: [CREAM, SLATE, 8, 2], 3261: [CREAM, SLATE, 8, 3], 3291: ['#cf9d78', SLATE, 8, 3],
    3022: [ORANGE, WHITE, 6, 2], 3014: [ORANGE, WHITE, 7, 2], 3017: [WHITE, '#c3c8cb', 6, 2], 3047: ['#e3dccb', WHITE, 7, 3], 3040: [ORANGE, SLATE, 6, 3, 1], 3037: [ORANGE, SLATE, 7, 3], 3260: [DARK, SLATE, 6, 2, 1], 3265: [BRICK, SLATE, 7, 3],
    3048: [CREAM, SLATE, 7, 1], 3039: [CREAM, SLATE, 7, 1], 3249: [CREAM, SLATE, 7, 1], 3284: [CREAM, SLATE, 7, 1], 3036: [CREAM, SLATE, 6, 1] };
  const LOW = [3023, 3016, 3018, 3049, 3041, 3034, 3267];                    // two floors between the towers, with terraces on top
  const HOUSES = [...Object.keys(BLOCKS).map(Number), ...LOW, ROUND, GARDEN].map(i => i - 3);
  const outline = i => Sim.decode(TRONDHEIM.buildings[i].split(',').slice(2).join(','));
  const middle = Q => Q.reduce((m, p) => [m[0] + p[0] / Q.length, m[1] + p[1] / Q.length], [0, 0]);
  const basin = (x, z) => x > 720 && x < 970 && z > 30 && z < 158 || x > 600 && x < 770 && z > 212 && z < 356;

  /** Walls, sides and balconies, also for solsiden.js. */
  const tools = (b, quad) => {
    const walls = (Q, y0, y1, c, surf = S.facade) => { b.surf(surf); Q.forEach((p, i) => quad(b, p, Q[(i + 1) % Q.length], y0, y1, c)); };
    /** The sides of a house: ends, length, the way out and the angle. */
    const sides = Q => { const m = middle(Q); return Q.map((a, i) => { const c = Q[(i + 1) % Q.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, e = [(c[0] - a[0]) / l, (c[1] - a[1]) / l], k = (a[1] - c[1]) * (m[0] - a[0]) + (c[0] - a[0]) * (m[1] - a[1]) > 0 ? -1 : 1; return { a, l, e, n: [-e[1] * k, e[0] * k], ry: -Math.atan2(e[1], e[0]) }; }); };
    const balcony = (s, t, w, y, rail = '#a9b7bd') => { const at = o => [s.a[0] + s.e[0] * t + s.n[0] * o, s.a[1] + s.e[1] * t + s.n[1] * o], p = at(0.75), q = at(1.48); b.surf(S.plain).box(w, 0.2, 1.5, p[0], y, p[1], '#c4c6c3', s.ry).box(w, 0.95, 0.07, q[0], y + 0.58, q[1], rail, s.ry); };
    return { walls, sides, balcony };
  };

  function build(P, b, { face, fan, quad, wind }) {
    const R = rng(1884), pick = a => a[Math.floor(R() * a.length)], { walls, sides, balcony } = tools(b, quad);

    for (const id in BLOCKS) {
      const [low, up, n, k, green] = BLOCKS[id], Q = wind(outline(id)), y1 = Y + (n - k) * F, y2 = Y + n * F, m = middle(Q); walls(Q, Y - 0.6, y1, low); walls(Q, y1, y2, up); b.surf(S.plain); Q.forEach((p, i) => quad(b, p, Q[(i + 1) % Q.length], y2, y2 + 0.5, '#8a9199')); b.surf(S.concrete); fan(b, Q, y2 + 0.32, ROOF);
      if (green) { b.surf(S.ground); fan(b, Q.map(p => [m[0] + (p[0] - m[0]) * 0.72, m[1] + (p[1] - m[1]) * 0.72]), y2 + 0.45, '#8f8a62'); for (let i = 0; i < 7; i++) b.surf(S.plain).add(new THREE.IcosahedronGeometry(0.6 + R() * 0.5, 0), '#6c8a48', m[0] + (R() - 0.5) * 7, y2 + 0.9, m[1] + (R() - 0.5) * 14); }
      if (+id === 3036) continue;
      const L = sides(Q).filter(s => s.l > 8), long = L.filter(s => s.l > 18), west = long.sort((p, q) => p.n[0] - q.n[0])[0], north = m[1] < 110, end = L.filter(s => s !== west && Math.abs(s.n[1]) > 0.7).sort((p, q) => (q.n[1] - p.n[1]) * (north ? 1 : -1))[0];
      for (let f = 1; f < n; f++) { if (west) for (const t of west.l > 26 ? [0.16, 0.42, 0.72] : [0.22, 0.7]) balcony(west, west.l * t, 4.6, Y + f * F); if (end && m[1] > 45) balcony(end, end.l * (north ? 0.24 : 0.5), north ? 4 : 5.5, Y + f * F); }
      const a = west ? west.ry : 0; b.surf(S.plain).box(3.4, 1.9, 3, m[0], y2 + 1.2, m[1], '#8d9299', a); for (const o of [-9, 7, 11]) if (west && west.l > 24) b.box(0.9, 0.7, 0.9, m[0] + west.e[0] * o, y2 + 0.6, m[1] + west.e[1] * o, '#6f747a', a);
    }
    for (const id of LOW) { const Q = wind(outline(id)), m = middle(Q); walls(Q, Y - 0.6, Y + 2 * F, '#6b6a68'); b.surf(S.concrete); fan(b, Q, Y + 2 * F, '#a39c8e'); b.surf(S.ground); fan(b, Q.map(p => [m[0] + (p[0] - m[0]) * 0.6, m[1] + (p[1] - m[1]) * 0.6]), Y + 2 * F + 0.06, '#7f9358'); }

    /* the round house */
    { let Q = outline(ROUND); for (let k = 0; k < 3; k++) Q = Q.flatMap((p, i) => { const n = Q[(i + 1) % Q.length]; return [[p[0] * 0.75 + n[0] * 0.25, p[1] * 0.75 + n[1] * 0.25], [p[0] * 0.25 + n[0] * 0.75, p[1] * 0.25 + n[1] * 0.75]]; });
      Q = wind(Q.filter((p, i) => { const n = Q[(i + 1) % Q.length]; return Math.hypot(n[0] - p[0], n[1] - p[1]) > 0.3; })); const m = middle(Q), out = k => Q.map((p, i) => { const a = Q[(i + Q.length - 1) % Q.length], c = Q[(i + 1) % Q.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = [(c[1] - a[1]) / l, -(c[0] - a[0]) / l]; return [p[0] + n[0] * k, p[1] + n[1] * k]; }), big = Math.hypot(...out(1)[0].map((v, i) => v - m[i])) > Math.hypot(...Q[0].map((v, i) => v - m[i])) ? 1 : -1, top = Y + 6 * F;
      walls(Q, Y - 0.6, top, '#706a65'); const band = out(0.35 * big); for (let f = 1; f <= 6; f++) { b.surf(S.plain); band.forEach((p, i) => quad(b, p, band[(i + 1) % band.length], Y + f * F - 0.14, Y + f * F + 0.14, '#9b948c')); }
      b.surf(S.ground); fan(b, band, top + 0.14, '#7d9a4c'); for (const [x, z, r] of [[756, 22, 3.6], [752, 34, 3], [771, 31, 3.4], [779, 34, 2.4]]) b.surf(S.concrete).cyl(r, r, 0.12, x, top + 0.22, z, '#a08c72', 14); b.surf(S.plain).cyl(3.4, 3.4, 2.6, 761, top + 1.4, 25, '#7b8086', 18).cyl(3.6, 3.6, 0.2, 761, top + 2.75, 25, '#a3a8b0', 18);
      const L = sides(Q); let run = 0; for (const s of L) { run += s.l; if (run < 6.5) continue; run = 0; for (let f = 1; f < 6; f++) balcony(s, s.l / 2, 3, Y + f * F, '#b08a68'); if (s.n[1] > 0.4) b.surf(S.plain).box(2, 2.4, 0.2, s.a[0] + s.n[0] * 0.12, Y + 1.2, s.a[1] + s.n[1] * 0.12, '#c4553a', s.ry); } }

    /* the garden on the south side */
    { const Q = wind(outline(GARDEN)); walls(Q, Y - 0.6, Y + 0.9, '#9c978c', S.concrete); b.surf(S.ground); fan(b, Q, Y + 0.9, '#7f9f55'); for (const [x, z] of [[899, 168], [934, 166], [967, 163]]) { b.surf(S.concrete).box(11, 0.1, 11, x, Y + 0.95, z, '#94796c', 0.13); b.surf(S.plain).add(new THREE.TorusGeometry(3.2, 0.35, 4, 20).rotateX(Math.PI / 2), '#5e4a45', x, Y + 1, z); } }

    /* the timber quay on posts along the north side, the gangway down to the jetty, and the steps at the inner end */
    b.surf(S.cladding); face(b, [[805, Y + 0.05, 93], [907, Y + 0.05, 93], [909, Y + 0.05, 97], [803, Y + 0.05, 97]], '#9a8468'); b.box(106, 0.7, 0.35, 856, Y - 0.25, 97, '#7d684f'); b.surf(S.worn); for (let x = 805; x < 908; x += 3.4) b.cyl(0.2, 0.2, 7, x, 0.4, 96.6, '#4f4034', 6);
    b.surf(S.steel).beam([788, Y + 0.1, 95.6], [799, 1.65, 98], 1.1, '#9aa0a0'); b.surf(S.cladding); for (let k = 0; k < 7; k++) b.box(2, 5, 26.4 - k * 0.1, 965 - k * 1.85, Y - 2.4 - k * 0.55, 121, k % 2 ? '#a98f70' : '#b59b7b'); for (const z of [114, 121, 128]) b.box(12, 0.5, 0.5, 959.5, Y - 1.2, z, '#8c7459', 0, 0, 0.29);

    /* jetties and boats */
    for (const [x, z, dx, dz, l] of Sim.MARINA.fingers) { const a = Math.atan2(dx, dz); b.surf(S.cladding).box(1.1, 0.5, l, x + dx * l / 2, 1.05, z + dz * l / 2, '#a8977d', a); b.surf(S.plain).box(0.9, 0.9, l * 0.94, x + dx * l / 2, 0.45, z + dz * l / 2, '#55534f', a).cyl(0.13, 0.13, 3.4, x + dx * (l - 0.4), 1, z + dz * (l - 0.4), '#6a5a49', 6); }
    for (const [x, z] of Sim.MARINA.rafts) b.surf(S.cladding).box(4.6, 0.6, 3, x, 0.35, z, '#cbc6b8');
    for (const { x, z, dx, dz, L, W, kind } of Sim.MARINA.boats) {
      const c = Sim.craftAt(x, z), hull = kind === 'sail' ? pick(['#8a5a38', '#f4f2ea', '#2a4560']) : pick(['#f1efe8', '#f1efe8', '#eceae2', '#f1efe8', '#2a4560', '#a33a30']);
      Afloat.small(b.tie(c), { x, z, psi: Math.atan2(dx, -dz) }, kind, L, W, [hull, kind === 'sail' ? pick(['#2a4560', '#e9e6da']) : '#2f4a63', (x * 7.3 + z * 3.1) % 1]); b.tie();
    }
  }
  const trees = () => [...Array(6).keys()].map(i => { const x = 819 + i * 8.6; return [x, 157.6 - (x - 797.5) * 0.128, 0.26]; });      // along Thaulowkaia
  window.Rosenborg = { build, tools, trees, HOUSES, basin };
})();
