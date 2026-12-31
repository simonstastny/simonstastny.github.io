/* Trondheim port: the main roads of Brattøra, after the street map, aerial pictures and street photographs. Havnegata with its three roundabouts, the main road on both sides
 * of Pirbrua with ramps up to the deck, the dip under the railway and Nidelv bru, the road along the station yard, and Gryta. Also lanes and railings on the two road bridges.
 * A road is a line through the middle; `hw` is half the width of the asphalt, `v` metres to the right of the line. Traffic keeps right. */
(function () {
  'use strict';
  const T = THREE, S = Mat.SURF, { rng, Builder } = Models, Y = 4, DECK = 5.2;
  const ASPH = '#6e6f71', KERB = '#c3bdb2', WALK = '#a7a199', GRASS = '#7b9650', WHITE = '#e4e2da', YELLOW = '#dba63a', CYCLE = '#87695f', STEEL = '#b9bec0', WALL = '#a29f96';
  /* heights above the ground: every layer has its own, or they would flicker */
  const H = { walk: 0.22, grass: 0.25, asph: 0.28, line: 0.32, ring: 0.33, mark: 0.37, isle: 0.46 };
  const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const lift = id => Sim.ROUTES.tug.lifts.find(l => l.id === id), PIR = lift(10), NID = lift(15);

  /* lines of the map that are drawn here instead; the long one along the yard keeps its western half */
  { const D = TRONDHEIM.roads, gone = new Set([957, 958, 959, 960, 964, 965, 970, 971, 1086, 1087, 1088, 1091, 1092, 1093, 1094, 1095, 1096, 1108, 1872, 1873]);
    const s = D[543], i = s.indexOf(','), P = Sim.decode(s.slice(i + 1)), k = P.findIndex(p => p[0] < -20); let x = 0, z = 0; D[543] = s.slice(0, i) + ',' + P.slice(k).map(p => { const q = [p[0] * 2 - x, p[1] * 2 - z]; x = p[0] * 2; z = p[1] * 2; return q.join(); }).join();
    TRONDHEIM.roads = D.filter((_, n) => !gone.has(n)); }

  /* middle, radius of the island and of the asphalt. The last one belongs to transitt.js */
  const A = { x: 448.5, z: -346, r0: 6.5, r1: 16.5 }, B = { x: 499.6, z: -286.5, r0: 7.5, r1: 19 }, C = { x: 619.5, z: -141.5, r0: 9, r1: 21.5 }, E = { x: 996, z: -59, r0: 8, r1: 17.6, far: true }, RINGS = [A, B, C, E], at = r => [r.x, r.z];
  const W = PIR.ends[0], O = PIR.ends[1], pd = [Math.cos(PIR.dir), Math.sin(PIR.dir)], off = (p, u, v) => [p[0] + pd[0] * u - pd[1] * v, p[1] + pd[1] * u + pd[0] * v];
  const dip = (x, z) => -3.2 * ss(-98, -34, z) * (1 - ss(28, 96, z)), PIT = 9.8;
  /* rise(s, l): how far the road stands above the ground, s metres along it. walk: from the kerb, [grass, pavement] on the left and on the right */
  const ROADS = [
    { P: [at(A), at(B)], hw: 7.4, median: 0.7, lanes: 4, walk: [[1.6, 3], [1.6, 3]] },
    { P: [at(B), [519.5, -265.5], [545, -235], [604, -166], at(C)], hw: 8.4, median: 0.8, lanes: 4, walk: [[2.4, 3], [2.4, 3]], busy: 7 },
    { P: [at(C), [617.3, -113], [610.5, -87], [599.5, -50], [588, -11.5], [579, 20.5], [551, 117], [531, 182]], hw: 8.2, median: 0.6, lanes: 4, walk: [[2.6, 2.6], [2.6, 2.6]], dip: true, busy: 8 },
    { P: [at(C), off(W, -14, 0), W], hw: 7.4, lanes: 4, walk: [[0.6, 4.4], [0.6, 4.4]], wide: true, rise: (s, l) => (DECK - Y - 0.2) * ss(24, l - 1, s), rail: true, busy: 1 },
    { P: [off(O, 0, -3.7), off(O, 14, -3.4), [825, -64.5], [850, -57.5], [886, -52], [921, -53], [952, -58.5], at(E)], hw: 3.7, lanes: 2, oneway: -1, walk: [[0.6, 4.4], null], rise: s => (DECK - Y - 0.2) * (1 - ss(1, 32, s)), rail: true, busy: 4 },
    { P: [off(O, 0, 3.7), off(O, 14, 3.9), [822, -55.5], [848, -47], [866, -43.6], [895, -41.3], [933, -46.5], [958, -51], at(E)], hw: 3.7, lanes: 2, oneway: 1, walk: [null, [0.6, 4.4]], rise: s => (DECK - Y - 0.2) * (1 - ss(1, 32, s)), rail: true, busy: 4 },
    { P: [at(B), [480, -268], [459, -250], [373, -172], [294, -99], [272.5, -80], [230, -49], [161, -13], [109, 6.8], [58, 27], [18, 46.6], [-27, 68.7]], hw: 5.2, lanes: 2, walk: [[1.8, 2.6], [1.8, 2.6]], busy: 9 },
    { P: [at(A), [470, -363], [487, -377], [492, -386], [491, -400]], hw: 4.2, lanes: 2, walk: [null, [0.4, 2.2]], busy: 1 },
    { P: [at(B), [520, -306], [542.5, -326], [566, -350], [582, -359], [597, -356]], hw: 4.2, lanes: 2, walk: [[0.4, 2.2], null], busy: 2 },
    { P: [at(A), [429, -325], [421, -318]], hw: 3.7, lanes: 2 }, { P: [at(A), [431, -354], [421, -367]], hw: 3.3, lanes: 2 },
    { P: [[421.5, 118], [428.5, 98], [462, 43.5], [485, 27], [519, 15.5], NID.ends[0]], hw: 3.6, lanes: 2, walk: [null, [0.4, 2.4]], meet: 'end', busy: 2 },
    { P: [NID.ends[1], [790, 0.6], [840, -2], [880, -0.6], [921, 0.5]], hw: 3.6, lanes: 2, walk: [null, [0.4, 2.4]], meet: 'start', busy: 2 }];
  for (const R of ROADS) {
    const c = new T.CatmullRomCurve3(R.P.map(p => new T.Vector3(p[0], 0, p[1])), false, 'centripetal'), l = c.getLength(), n = Math.ceil(l / 3), q = c.getSpacedPoints(n); R.l = l;
    R.L = q.map((p, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(n, i + 1)], k = Math.hypot(b.x - a.x, b.z - a.z), e = [(b.x - a.x) / k, (b.z - a.z) / k]; let d = 99; for (const r of RINGS) d = Math.min(d, Math.hypot(p.x - r.x, p.z - r.z) - r.r1); return { i, s: l * i / n, x: p.x, z: p.z, e, n: [-e[1], e[0]], d, hw: R.hw + (R.lanes > 2 || R.oneway ? 1.8 : 2.8) * Math.max(0, 1 - Math.max(0, d) / 15) ** 2, m: Math.max(R.median || 0, R.oneway || d > 15 ? 0 : (R.lanes > 2 ? 1.6 : 1.3) * (1 - Math.max(0, d) / 15)) }; });
    R.out = Math.max(...(R.walk || []).map(w => w ? w[0] + w[1] : 0), 0.5);
  }

  const CELL = 12, cells = new Map(), key = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
  for (const R of ROADS) for (const p of R.L) { const k = key(p.x, p.z); (cells.get(k) || cells.set(k, []).get(k)).push([p, R]); }
  /** Is this spot on the asphalt, or within `more` metres of it? */
  const on = (x, z, more = 0) => { if (x < -40 || x > 1020 || z < -430 || z > 210) return false; if (RINGS.some(r => !r.far && Math.hypot(x - r.x, z - r.z) < r.r1 + more)) return true; for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) for (const [p, R] of cells.get(key(x + i * CELL, z + j * CELL)) || []) if (Math.hypot(x - p.x, z - p.z) < Math.max(p.hw, R.dip && dip(p.x, p.z) < -0.1 ? PIT + 1 : 0) + more) return true; return false; };
  const noCars = (x, z) => on(x, z, 5);
  const X = (p, v) => [p.x + p.n[0] * v, p.z + p.n[1] * v];
  /** The opening in the ground where the road goes under the railway. */
  const HOLE = (() => { const L = ROADS[2].L.filter(p => dip(p.x, p.z) < -0.03); return [...L.map(p => X(p, PIT + 0.2)), ...L.reverse().map(p => X(p, -PIT - 0.2))]; })();

  /** Lanes, cycle paths and railings on a bridge, between u0 and u1 along it. X(u, v, h) gives the place, h metres above the deck. */
  function dress(b, id, u0, u1, X, face) {
    const band = (v0, v1, c, h, a = u0, e = u1) => { b.surf(S.ground); face(b, [X(a, v0, h), X(e, v0, h), X(e, v1, h), X(a, v1, h)], c); }, dash = (v, w, c, on, gap) => { for (let u = Math.ceil(u0 / gap) * gap; u + on < u1; u += gap) band(v - w / 2, v + w / 2, c, 0.12, u, u + on); };
    const rail = (v, h, c, n) => { b.surf(S.steel); for (let k = 1; k <= n; k++) b.beam(X(u0, v, h * k / n), X(u1, v, h * k / n), k === n ? 0.13 : 0.08, c); for (let u = Math.ceil(u0 / 2.5) * 2.5; u <= u1; u += 2.5) b.beam(X(u, v, 0), X(u, v, h), 0.1, c); };
    if (id === 10) {
      band(-7.5, 7.5, ASPH, 0.08); for (const s of [-1, 1]) { band(s * 7.5, s * 8.4, WALK, 0.06); band(s * 8.4, s * 12.4, CYCLE, 0.08); dash(s * 10.4, 0.14, YELLOW, 1.5, 4.5); band(s * 7.02, s * 7.17, WHITE, 0.12); dash(s * 3.6, 0.14, WHITE, 3, 9); band(s * 0.12, s * 0.27, YELLOW, 0.12); rail(s * 7.95, 0.95, STEEL, 2); rail(s * 12.65, 1.25, '#d3d6d6', 4); }
    } else { band(-4.4, 2.8, ASPH, 0.08); band(2.8, 4.6, WALK, 0.1); band(-4.15, -4, WHITE, 0.12); band(2.4, 2.55, WHITE, 0.12); dash(-0.8, 0.14, YELLOW, 3, 9); for (const v of [-4.6, 4.6]) rail(v, 1.1, STEEL, 3); }
  }

  function build(P, G, { face, lay }) {
    const b = new Builder(), R0 = rng(706), pick = a => a[Math.floor(R0() * a.length)]; b.settled = true;
    const cars = [], pole = (x, z, y, d, arm) => { b.surf(S.steel).cyl(0.08, 0.14, 8.6, x, y + 4.3, z, '#4f575a', 6).box(0.3, 0.14, 1.9, x + d[0] * 0.8, y + 8.6, z + d[1] * 0.8, '#4f575a', Math.atan2(d[0], d[1])); P.lamps.push({ p: [x + d[0] * 1.5, y + 8.3, z + d[1] * 1.5], c: '#ffdca6', s: 5.5, ...(arm ? { r: 60, k: 0.75 } : {}) }); };
    ROADS.forEach((R, no) => {
      const { L } = R, N = L.length;
      for (const p of L) { const w = p.hw + R.out; p.g = Math.max(...[-w, -w / 2, 0, w / 2, w].map(v => lay(...X(p, v)))); if (R.dip) p.g = Y; p.y = p.g + (R.dip ? dip(p.x, p.z) : R.rise ? R.rise(p.s, R.l) : 0); if (R.meet) { const d = R.meet === 'end' ? R.l - p.s : p.s; p.y += (DECK - 0.2 - p.y) * (1 - ss(1, 30, d)); } }
      /* on the ramps the pavement is as far out as on the bridge */
      const e = (p, v, h) => { const q = X(p, v); return [q[0], p.y + h, q[1]]; }, fn = f => typeof f === 'function' ? f : () => f;
      const band = (f0, f1, c, h, ok = () => true, sf = S.ground) => { f0 = fn(f0); f1 = fn(f1); b.surf(sf); for (let i = 1; i < N; i++) { const p = L[i - 1], q = L[i]; if (p.d < -3 && q.d < -3 || !ok(p, q, i)) continue; face(b, [e(p, f0(p), h), e(q, f0(q), h), e(q, f1(q), h), e(p, f1(p), h)], c); } };
      const clear = (p, q) => Math.min(p.d, q.d) > 1, dashed = (p, q, i) => clear(p, q) && i % 3 === 0;
      band(p => -p.hw, p => p.hw, ASPH, H.asph);
      for (const [k, s] of [[0, -1], [1, 1]]) {
        const w = R.walk?.[k]; band(p => s * p.hw, p => s * (p.hw + 0.4), KERB, H.walk); if (!w) continue;
        const flat = p => R.dip && dip(p.x, p.z) < -0.03;      // beside the dip the pavement stays up on the ground
        const up = (v0, v1, c, h) => { b.surf(S.ground); for (let i = 1; i < N; i++) { const p = L[i - 1], q = L[i]; if (Math.min(p.d, q.d) < 0) continue; const o = (p, v) => { const x = X(p, s * (flat(p) ? PIT + 0.4 - p.hw + v : v) + s * p.hw); return [x[0], (R.dip ? Y : p.y) + h, x[1]]; }; face(b, [o(p, v0), o(q, v0), o(q, v1), o(p, v1)], c); } };
        const grass = w[0] > 1; up(0.4, w[0], grass ? GRASS : WALK, grass ? H.grass : H.walk); up(w[0], w[0] + w[1], R.rail ? CYCLE : WALK, H.walk);
        if (R.rail) band(s * (R.hw + 0.6 + 2.35), s * (R.hw + 0.6 + 2.5), YELLOW, H.asph, (p, q, i) => p.y > p.g + 0.05 && i % 2 === 0);
      }
      /* the kerbs in the middle, and what is painted on the asphalt */
      const mid = (p, q) => Math.max(p.m, q.m) > 0.25 && Math.min(p.d, q.d) > 0.8; b.surf(S.ground);
      if (!R.oneway) { band(p => -Math.max(0.12, p.m), p => Math.max(0.12, p.m), KERB, H.isle, mid); for (let i = 1; i < N; i++) if (mid(L[i - 1], L[i])) for (const s of [-1, 1]) { const f = (p, h) => e(p, s * Math.max(0.12, p.m), h); face(b, [f(L[i - 1], H.asph), f(L[i], H.asph), f(L[i], H.isle), f(L[i - 1], H.isle)], '#a9a398', L[i].n[0] * s, L[i].n[1] * s); } }
      for (const s of [-1, 1]) band(p => s * (p.hw - 0.4), p => s * (p.hw - 0.25), WHITE, H.line, clear);
      const none = (p, q) => clear(p, q) && !mid(p, q); if (R.oneway) band(-0.07, 0.07, WHITE, H.line, dashed); else if (R.lanes > 2) { for (const s of [-1, 1]) { band(p => s * (p.hw + p.m) / 2 - 0.07, p => s * (p.hw + p.m) / 2 + 0.07, WHITE, H.line, dashed); band(s * 0.12, s * 0.27, YELLOW, H.line, none); } } else band(-0.08, 0.08, YELLOW, H.line, (p, q, i) => none(p, q) && i % 3);
      /* before each roundabout: stripes for people on foot, and the teeth that say give way */
      L.forEach((p, i) => { const q = L[i + 1]; if (!q) return; for (const [d0, teeth] of [[7, 0], [0.7, 1]]) { if ((p.d - d0) * (q.d - d0) > 0 || p.d === q.d) continue; const sg = q.d < p.d ? 1 : -1, t = (d0 - p.d) / (q.d - p.d), c = { ...p, x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, y: p.y + (q.y - p.y) * t }, r = (u0, u1, v0, v1) => { const f = (u, v) => { const o = e(c, v, H.line + 0.01); return [o[0] + p.e[0] * u, o[1], o[2] + p.e[1] * u]; }; face(b, [f(u0, v0), f(u1, v0), f(u1, v1), f(u0, v1)], WHITE); }; b.surf(S.ground); if (!teeth && no > 8) continue; for (let v = -p.hw + 0.7; v < p.hw - 0.7; v += teeth ? 0.9 : 1.1) { if (Math.abs(v + 0.25) < p.m + 0.35 && !R.oneway) continue; if (teeth && (R.oneway ? R.oneway !== sg : v * sg < 0)) continue; r(teeth ? -0.25 : -1.5, teeth ? 0.25 : 1.5, v, v + 0.5); } } });

      /* ramps up to a bridge: walls down to the ground, railings above; the dip under the railway: walls up to it */
      for (const s of [-1, 1]) {
        const w = R.walk?.[s < 0 ? 0 : 1], edge = p => s * (R.dip ? PIT : p.hw + (w ? w[0] + w[1] : 0.4)); let post = 0;
        for (let i = 1; i < N; i++) {
          const p = L[i - 1], q = L[i], a = X(p, edge(p)), c = X(q, edge(q)), n = [q.n[0] * s, q.n[1] * s];
          if (R.dip) {
            if (dip(p.x, p.z) > -0.03 && dip(q.x, q.z) > -0.03) continue; const deep = Math.max(dip(p.x, p.z), dip(q.x, q.z)) < -0.35, top = Y + (deep ? 0.95 : 0.3), a2 = X(p, edge(p) + s * 0.4), c2 = X(q, edge(q) + s * 0.4); b.surf(S.concrete);
            face(b, [[a[0], p.y, a[1]], [c[0], q.y, c[1]], [c[0], top, c[1]], [a[0], top, a[1]]], WALL, -n[0], -n[1]); face(b, [[a2[0], Y - 0.2, a2[1]], [c2[0], Y - 0.2, c2[1]], [c2[0], top, c2[1]], [a2[0], top, a2[1]]], WALL, ...n); face(b, [[a[0], top, a[1]], [c[0], top, c[1]], [c2[0], top, c2[1]], [a2[0], top, a2[1]]], '#b8b4a9');
            face(b, [e(p, s * (p.hw + 0.4), H.walk), e(q, s * (q.hw + 0.4), H.walk), e(q, s * PIT, H.walk), e(p, s * PIT, H.walk)], '#8f8c85');
          } else if (R.rise || R.meet || Math.max(p.y - lay(...a), q.y - lay(...c)) > 0.12) {
            b.surf(S.concrete); const g0 = lay(...a) - 0.2, g1 = lay(...c) - 0.2; if (p.y - g0 > 0.22 || q.y - g1 > 0.22) face(b, [[a[0], g0, a[1]], [c[0], g1, c[1]], [c[0], q.y + H.walk, c[1]], [a[0], p.y + H.walk, a[1]]], WALL, ...n);
            if ((R.rail && w && p.y - p.g > 0.15 || R.meet && Math.abs(p.y - p.g) > 0.1) && Math.min(p.y - lay(...a), q.y - lay(...c)) > 0.25) { b.surf(S.steel); for (const h of [0.45, 0.8, 1.2]) b.beam([a[0], p.y + H.walk + h, a[1]], [c[0], q.y + H.walk + h, c[1]], h > 1 ? 0.13 : 0.08, '#d3d6d6'); b.beam([a[0], p.y + H.walk, a[1]], [a[0], p.y + H.walk + 1.2, a[1]], 0.1, '#d3d6d6'); }
          }
        }
      }
      /* lamps on both sides in turn, and the traffic, which keeps right */
      if (R.walk && !R.wide) { let next = 16, side = 1; for (const p of L) { if (p.s < next || p.d < 4) continue; next = p.s + (R.lanes > 2 ? 21 : 32); side = R.walk[0] && R.walk[1] ? -side : R.walk[1] ? 1 : -1; if (p.y > p.g + 0.3 || R.dip && dip(p.x, p.z) < -0.05 && p.z > -26 && p.z < 32) continue; const v = side * (R.dip && dip(p.x, p.z) < -0.03 ? PIT + 1.2 : p.hw + 0.9), q = X(p, v); pole(q[0], q[1], p.g, [-p.n[0] * side, -p.n[1] * side], p.i % 4 === 0); } }
      for (let k = 0, tries = 0; k < (R.busy || 0) && tries < 90; tries++) { const p = pick(L), fwd = R.oneway || (R0() < 0.5 ? 1 : -1); if (p.d < 5 || p.s < 6 || p.s > R.l - 6) continue; const half = R.oneway ? (R0() < 0.5 ? -1.85 : 1.85) : R.lanes > 2 ? fwd * (p.m + (p.hw - p.m) * (R0() < 0.6 ? 0.74 : 0.27)) : fwd * p.hw * 0.48, q = X(p, half); if (cars.some(c => Math.hypot(c[0] - q[0], c[2] - q[1]) < 9)) continue; cars.push([q[0], p.y + H.asph + 0.02, q[1], -Math.atan2(p.e[0] * fwd, -p.e[1] * fwd), pick(Models.CAR_COLORS)]); k++; }
    });

    /* the roundabouts */
    for (const r of RINGS) {
      if (r.far) continue; const y = Y, f = (a, d, h) => [r.x + Math.cos(a) * d, y + h, r.z + Math.sin(a) * d], n = 48, ring = (d0, d1, c, h, ok = () => true) => { b.surf(S.ground); for (let i = 0; i < n; i++) { if (!ok(i)) continue; const a = i / n * Math.PI * 2, e = (i + 1) / n * Math.PI * 2; face(b, d0 ? [f(a, d0, h), f(e, d0, h), f(e, d1, h), f(a, d1, h)] : [f(a, 0, h), f(a, d1, h), f(e, d1, h)], c); } };
      ring(r.r1, r.r1 + 0.4, KERB, H.walk + 0.015); ring(r.r1 + 0.4, r.r1 + 3.4, WALK, H.walk - 0.02); ring(r.r0 - 0.1, r.r1, ASPH, H.ring); if (r !== A) ring((r.r0 + r.r1) / 2 + 0.6, (r.r0 + r.r1) / 2 + 0.75, WHITE, H.mark, i => i % 3 === 0);
      ring(r.r0 - 2, r.r0, '#a08d80', H.isle); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, e = (i + 1) / n * Math.PI * 2; face(b, [f(a, r.r0, H.ring), f(e, r.r0, H.ring), f(e, r.r0, H.isle), f(a, r.r0, H.isle)], KERB, Math.cos(a), Math.sin(a)); face(b, [f(a, r.r0 - 2, H.isle), f(e, r.r0 - 2, H.isle), f(e, r.r0 - 3.4, 0.95), f(a, r.r0 - 3.4, 0.95)], GRASS); }
      ring(0, r.r0 - 3.4, GRASS, 0.95); const c = (r.r0 + r.r1) / 2; for (const a of r === A ? [2.2] : [0.7, 3.9]) { const d = c + (r === A ? 0 : 3.2); cars.push([r.x + Math.cos(a) * d, y + H.ring + 0.02, r.z + Math.sin(a) * d, a, pick(Models.CAR_COLORS)]); }
    }
    const m = b.mesh(); G.add(m); G.add(Models.cars(cars, 1706, true));
  }

  const trees = () => [[B.x, B.z, 0.62], [C.x - 2, C.z + 1, 0.72], [C.x + 2.4, C.z - 1.6, 0.6], [C.x + 1, C.z + 3, 0.5], [A.x, A.z, 0.5]];
  const inside = (Q, [x, z]) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > z) !== (Q[j][1] > z) && x < (Q[j][0] - Q[i][0]) * (z - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) c = !c; return c; };
  /** The holes in a plate of ground, with the dip added where it belongs. */
  const holes = (out, L) => inside(out, HOLE[0]) ? [...L, HOLE] : L;
  window.Havnegata = { holes, build, dress, trees, on, noCars, HOLE, PIT, DRESSED: [10, 15] };
})();
