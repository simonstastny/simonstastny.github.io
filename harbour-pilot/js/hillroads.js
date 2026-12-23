'use strict';
/* Roads on the hills, all over the map. The map only paints them on the ground, so they would lean with the hill. Here each gets a surface of its own that is
 * level from side to side and only climbs along its length, with a bank or a wall of stone down to the ground on either side. */
(function () {
  const T = THREE, S = Mat.SURF, CELL = 24;

  /** The runs of road to build: points in the middle with the height of the level surface, the direction across and half the width. */
  function runs(list, lay, taken) {
    const roads = [], nodes = new Map(), key = p => p[0] + ',' + p[1];
    for (const s of list) {
      const i = s.indexOf(','), hw = +s.slice(0, i) / 2, Q = Sim.decode(s.slice(i + 1)).filter((p, k, L) => !k || p[0] !== L[k - 1][0] || p[1] !== L[k - 1][1]); if (Q.length < 2) continue; const STEP = Math.hypot(Q[0][0], Q[0][1] - 300) > 3200 ? 12 : 6;
      const L = [{ x: Q[0][0], z: Q[0][1], k: key(Q[0]) }]; for (let k = 1; k < Q.length; k++) { const a = Q[k - 1], c = Q[k], l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(l / STEP)); for (let m = 1; m <= n; m++) L.push({ x: a[0] + (c[0] - a[0]) * m / n, z: a[1] + (c[1] - a[1]) * m / n, k: m === n ? key(c) : null }); }
      L.forEach((p, k) => { const a = L[Math.max(0, k - 1)], c = L[Math.min(L.length - 1, k + 1)], l = Math.hypot(c.x - a.x, c.z - a.z) || 1; p.n = [-(c.z - a.z) / l, (c.x - a.x) / l]; p.e = [(c.x - a.x) / l, (c.z - a.z) / l]; p.m = lay(p.x, p.z); p.g = l; p.d = lay(c.x, c.z) - lay(a.x, a.z); p.lean = Math.abs(lay(p.x + p.n[0] * hw, p.z + p.n[1] * hw) - lay(p.x - p.n[0] * hw, p.z - p.n[1] * hw)) / hw / 2 > 0.035; });
      if (!L.some(p => p.lean)) continue;
      /* only where the ground leans, and a little further; short level pieces in between come along */
      let last = -99; L.forEach((p, k) => { if (!p.lean) return; for (let i = k - last < 24 ? last : Math.max(0, k - 5); i <= Math.min(L.length - 1, k + 5); i++) L[i].on = true; last = k; });
      for (const p of L) { if (p.on) p.on = !taken(p.x, p.z, p.m); p.r = 0; if (!p.on) continue; p.y = -1e3;
        for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-0.5, 0, 0.5]) p.y = Math.max(p.y, lay(p.x + p.n[0] * hw * u + p.e[0] * STEP * v, p.z + p.n[1] * hw * u + p.e[1] * STEP * v) - v * STEP * p.d / p.g); p.r = p.y - p.m; }
      if (L.some(p => p.on)) roads.push({ hw, L, STEP });
    }
    /* where roads meet they have one height; it fades out along each of them */
    for (let t = 0; t < 3; t++) {
      for (const { L } of roads) for (const p of L) if (p.k && p.on) nodes.set(p.k, Math.max(nodes.get(p.k) ?? 0, p.r));
      for (const { L, STEP } of roads) { for (const p of L) if (p.k && p.on) p.r = nodes.get(p.k); for (let k = 1; k < L.length; k++) L[k].r = Math.max(L[k].r, L[k - 1].r - 0.07 * STEP); for (let k = L.length - 2; k >= 0; k--) L[k].r = Math.max(L[k].r, L[k + 1].r - 0.07 * STEP); }
    }
    for (const { L } of roads) for (const p of L) p.y = p.m + p.r + 0.08;
    return roads;
  }

  let seats = new Map();
  /** Height of a raised road at this spot, or null. */
  function top(x, z) { let best = null; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [p, q, hw] of seats.get((Math.floor(x / CELL) + i) * 4096 + Math.floor(z / CELL) + j) || []) { const ex = q.x - p.x, ez = q.z - p.z, t = Math.max(0, Math.min(1, ((x - p.x) * ex + (z - p.z) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(x - p.x - ex * t, z - p.z - ez * t) < hw + 0.3) best = Math.max(best ?? -1e3, p.y + (q.y - p.y) * t); } return best; }

  function build(G, { face, lay, list, taken }) {
    const roads = build.roads = runs(list, lay, taken), tiles = new Map(); seats = new Map(); let b;
    for (const { hw, L } of roads) {
      { const k = Math.floor(L[L.length >> 1].x / 900) + ',' + Math.floor(L[L.length >> 1].z / 900); b = tiles.get(k); if (!b) { tiles.set(k, b = new Models.Builder()); b.settled = true; } }
      const w = hw + 0.5, foot = (p, s) => { const at = m => [p.x + p.n[0] * s * (w + m), p.z + p.n[1] * s * (w + m)]; for (const k of [0.75, 3]) for (let m = 0.3; m <= (k < 1 ? 7 : 4); m += 0.4) { const q = at(m), y = lay(...q); if (p.y - m * k <= y) return { q: [q[0], y - 0.25, q[1]], wall: k > 1 }; } const q = at(0.4); return { q: [q[0], lay(...q) - 0.4, q[1]], wall: true }; };
      for (const p of L) if (p.on) { p.a = foot(p, -1); p.c = foot(p, 1); }
      const e = (p, u) => [p.x + p.n[0] * u, p.y, p.z + p.n[1] * u];
      /* the end of a raised road is closed as well */
      L.forEach((p, k) => { for (const o of [-1, 1]) if (p.on && L[k - o]?.on && !L[k + o]?.on) { const x = [-w, 0, w].map(u => [p.x + p.n[0] * u, p.z + p.n[1] * u]), h = x.map(q => lay(...q) - 0.3); if (p.y - Math.min(...h) < 0.5) continue; b.surf(S.concrete); for (const i of [0, 1]) face(b, [[x[i][0], p.y, x[i][1]], [x[i + 1][0], p.y, x[i + 1][1]], [x[i + 1][0], h[i + 1], x[i + 1][1]], [x[i][0], h[i], x[i][1]]], '#8f8b80', p.e[0] * o + 1e-6, p.e[1] * o); } });
      for (let k = 1; k < L.length; k++) { const p = L[k - 1], q = L[k]; if (!p.on || !q.on) continue; const c = Math.floor(p.x / CELL) * 4096 + Math.floor(p.z / CELL); (seats.get(c) || seats.set(c, []).get(c)).push([p, q, hw]); b.surf(S.ground); face(b, [e(p, -hw), e(q, -hw), e(q, hw), e(p, hw)], '#6c6d6e');
        for (const [s, f] of [[-1, 'a'], [1, 'c']]) { const wall = p[f].wall || q[f].wall; b.surf(S.ground); face(b, [e(p, hw * s), e(q, hw * s), e(q, w * s), e(p, w * s)], '#a5a294'); b.surf(wall ? S.concrete : S.ground); face(b, [e(p, w * s), e(q, w * s), q[f].q, p[f].q], wall ? '#8f8b80' : '#6d8a48', p.n[0] * s + 1e-6, p.n[1] * s); } }
    }
    for (const t of tiles.values()) if (t.p.length) { const m = t.mesh(); m.castShadow = false; G.add(m); }
  }
  window.HillRoads = { build, runs, top };
})();
