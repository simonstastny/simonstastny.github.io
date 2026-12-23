/* Harbour Pilot: models, all built in code. Ship-shaped things point to -z with starboard at +x. */
(function () {
  'use strict';
  const T = THREE;

  function rng(seed) { let a = seed * 7919 + 13; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /** Collects coloured primitives into one mesh, so a whole crane is a single draw call. */
  class Builder {
    constructor() { this.p = []; this.n = []; this.s = []; this.id = 0; this.c = []; this.m = new T.Matrix4(); }
    /** What follows belongs to this moored boat, until the next `tie`. With `rope` ([x, z] aboard, [x, z] ashore) it is a rope that only follows with one end. */
    tie(craft, rope) { const l = this.ties ||= [], q = l[l.length - 1]; if (q && q.n === undefined) q.n = this.p.length - q.a; if (craft) l.push({ craft, a: this.p.length, rope }); return this; }
    surf(id) { this.id = id; return this; }                // surface of the parts that follow, see Mat.SURF
    add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      this.m.makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z);
      g.applyMatrix4(this.m);
      const P = g.attributes.position.array, N = g.attributes.normal.array, col = new T.Color(color);
      for (let i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(N[i]); }
      for (let i = 0; i < P.length / 3; i++) { this.c.push(col.r, col.g, col.b); this.s.push(this.id); }
      return this;
    }
    box(w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) { return this.add(new T.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
    /** Adds another builder's parts, scaled and moved. */
    merge(o, x, y, z, k = 1) { for (let i = 0; i < o.p.length; i += 3) this.p.push(x + o.p[i] * k, y + o.p[i + 1] * k, z + o.p[i + 2] * k); for (const c of ['n', 'c', 's']) for (const v of o[c]) this[c].push(v); return this; }
    cyl(r0, r1, h, x, y, z, color, seg = 12, rx = 0, rz = 0) { return this.add(new T.CylinderGeometry(r0, r1, h, seg), color, x, y, z, rx, 0, rz); }
    beam(a, b, t, color) {                                  // square bar between two points
      const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), L = d.length();
      const g = new T.BoxGeometry(t, L, t);
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
      g.applyQuaternion(q); const c = A.add(B).multiplyScalar(0.5);
      return this.add(g, color, c.x, c.y, c.z);
    }
    /** Two pieces of different colour in exactly the same plane would flicker, so the smaller one is moved a finger's breadth out in front of the other. */
    settle() {
      const { p, n, c, s } = this, F = [], cells = new Map(), GAP = 0.025, KIN = 1e-4;
      for (let i = 0, last = null; i < p.length; i += 9) {
        const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2], vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz); if (L < 1e-4) { last = null; continue; }
        const k = (nx * n[i] + ny * n[i + 1] + nz * n[i + 2] < 0 ? -1 : 1) / L; nx *= k; ny *= k; nz *= k;
        if (last && c[last.i] === c[i] && c[last.i + 1] === c[i + 1] && c[last.i + 2] === c[i + 2] && s[last.i / 3] === s[i / 3] && nx * last.nx + ny * last.ny + nz * last.nz > 1 - KIN && Math.abs((p[i] - p[last.i]) * nx + (p[i + 1] - p[last.i + 1]) * ny + (p[i + 2] - p[last.i + 2]) * nz) < 0.004 && last.e === i && Math.hypot(p[i] - p[last.i], p[i + 1] - p[last.i + 1], p[i + 2] - p[last.i + 2]) < 1e-6) { last.e = i + 9; last.A += L / 2; }
        else F.push(last = { i, e: i + 9, nx, ny, nz, A: L / 2, up: 0 });
      }
      F.sort((a, b) => b.A - a.A || a.i - b.i); const S = 24, on = (f, x, y, z, a, b) => { const q = a === 0 ? x : y, w = b === 1 ? y : z; for (let i = f.i; i < f.e; i += 9) { const ax = p[i + a], ay = p[i + b], bx = p[i + 3 + a], by = p[i + 3 + b], cx = p[i + 6 + a], cy = p[i + 6 + b], e = (bx - ax) * (w - ay) - (by - ay) * (q - ax), g = (cx - bx) * (w - by) - (cy - by) * (q - bx), h = (ax - cx) * (w - cy) - (ay - cy) * (q - cx); if (e > 0 && g > 0 && h > 0 || e < 0 && g < 0 && h < 0) return true; } return false; };
      for (const f of F) {
        if (f.A < 0.02) break; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = f.i; i < f.e; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]); }
        let lid = 1; const dir = (Math.round(f.nx * 6) + 7) * 225 + (Math.round(f.ny * 6) + 7) * 15 + Math.round(f.nz * 6) + 7, met = new Set(), i0 = Math.floor(x0 / S), i1 = Math.min(i0 + 20, Math.floor(x1 / S)), j0 = Math.floor(z0 / S), j1 = Math.min(j0 + 20, Math.floor(z1 / S)), X = Math.abs(f.nx), Y = Math.abs(f.ny), Z = Math.abs(f.nz), a = X >= Y && X >= Z ? 1 : 0, b = Z >= X && Z >= Y ? 1 : 2;
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          const o = x => Math.round((f.nx * (p[f.i] - i * S) + f.ny * p[f.i + 1] + f.nz * (p[f.i + 2] - j * S)) * 4) + x, key = o => ((i + 500) * 1000 + j + 500) * 3375 * 1024 + dir * 1024 + (o & 1023);
          for (const t of [-1, 0, 1]) for (const g of cells.get(key(o(t))) || []) {
            if (met.has(g) || g.nx * f.nx + g.ny * f.ny + g.nz * f.nz < 1 - KIN || c[g.i] === c[f.i] && c[g.i + 1] === c[f.i + 1] && c[g.i + 2] === c[f.i + 2] && s[g.i / 3] === s[f.i / 3]) continue; const d = (p[f.i] - p[g.i]) * g.nx + (p[f.i + 1] - p[g.i + 1]) * g.ny + (p[f.i + 2] - p[g.i + 2]) * g.nz; if (d > 0.13 || d < -0.13 || d > 0.02 && g.up + GAP <= d) continue; met.add(g);
            let hit = false; for (let q = f.i; q < f.e && !hit; q += 9) { const mx = (p[q] + p[q + 3] + p[q + 6]) / 3, my = (p[q + 1] + p[q + 4] + p[q + 7]) / 3, mz = (p[q + 2] + p[q + 5] + p[q + 8]) / 3; hit = on(g, mx, my, mz, a, b); for (let v = 0; v < 9 && !hit; v += 3) hit = on(g, p[q + v] * 0.85 + mx * 0.15, p[q + v + 1] * 0.85 + my * 0.15, p[q + v + 2] * 0.85 + mz * 0.15, a, b); }
            if (hit && d > -0.02) f.up = Math.max(f.up, Math.min(0.12, g.up + GAP - d)); else if (hit) lid = Math.min(lid, (g.up - d) / 2);
          }
          if (i === i1 && j === j1 && f.up > lid) f.up = lid;
          const k = key(o(0)), l = cells.get(k); if (l) l.push(f); else cells.set(k, [f]);
        }
      }
      for (const f of F) if (f.up > 0) for (let i = f.i; i < f.e; i += 3) { p[i] += f.nx * f.up; p[i + 1] += f.ny * f.up; p[i + 2] += f.nz * f.up; }
      return this;
    }
    geometry() {
      if (!this.settled) this.settle();
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
      g.setAttribute('surf', new T.Float32BufferAttribute(this.s, 1));
      return g;
    }
    mesh(shadow = true) {
      const m = new T.Mesh(this.geometry(), Builder.mat); if (this.ties) { this.tie(); for (const { craft, ...q } of this.ties) (craft.parts ||= []).push({ mesh: m, ...q }); }
      m.castShadow = m.receiveShadow = shadow; return m;
    }
  }
  Builder.mat = Mat.lit(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), true);

  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }

  /* Containers */
  const BOX_COLORS = ['#b5402c', '#c9612a', '#1f5d8c', '#2f7f86', '#d9d6cc', '#7c2f2a', '#3d7550', '#e0a72e', '#4a5a66', '#a8332f', '#2b4a73', '#c7c2b4'];
  let boxMat;
  const boxGeo = new T.BoxGeometry(2.44, 2.55, 12.2);
  {                                                          // UVs into the container sheet: sides, roof, ends
    const uv = boxGeo.attributes.uv, side = [0.002, 0.623], end = [0.627, 0.748], roof = [0.752, 0.998];
    for (let i = 0; i < 24; i++) { const f = i >> 2, [a, b] = f < 2 ? side : f < 4 ? roof : end; let u = uv.getX(i), v = uv.getY(i); if (f === 2 || f === 3) [u, v] = [v, u]; uv.setXY(i, a + (b - a) * u, v); }
  }
  function containers(list, seed) {                          // list of [x, y, z, rotated]
    boxMat = boxMat || Mat.lit(new T.MeshLambertMaterial(), 'container');
    const R = rng(seed), geo = boxGeo.clone(), m = new T.InstancedMesh(geo, boxMat, list.length), M = new T.Matrix4(), c = new T.Color();
    list.forEach(([x, y, z, rot], i) => {
      M.makeRotationY(rot ? Math.PI / 2 : 0).setPosition(x, y, z); m.setMatrixAt(i, M);
      c.set(BOX_COLORS[Math.floor(R() ** 1.3 * BOX_COLORS.length)]).multiplyScalar(0.8 + R() * 0.3); m.setColorAt(i, c);
    });
    geo.setAttribute('livery', new T.InstancedBufferAttribute(Float32Array.from(list, () => Math.floor(R() * 8)), 1));
    m.castShadow = m.receiveShadow = true; return m;
  }

  /* Hull: half-breadths lofted from stern (t=0) to stem (t=1) */
  function hullWidth(t, y) {
    const deck = Math.max(0, Math.min(1, y / 10));
    const aft = t < 0.16 ? 1 - (1 - t / 0.16) ** 2 * (0.5 - 0.34 * deck) : 1;
    const e = 0.70 + 0.06 * deck, p = 1.5 + 1.0 * deck;
    const fore = t > e ? 1 - ((t - e) / (1 - e)) ** p : 1;
    return 15 * Math.max(0, aft * fore) * (y < 0 ? 0.96 : 1);
  }
  function hullF(t, y) { const d = Math.max(0, Math.min(1.35, y / 10)); return -97 - 3 * d + t * (190 + 7 * d); }
  const sheer = t => 10 + 3.2 * Math.max(0, Math.min(1, (t - 0.86) / 0.04));

  function hullBand(ys, color) {
    const N = 64, pos = [], idx = [];
    for (const side of [-1, 1]) for (let k = 0; k < ys.length; k++) for (let i = 0; i <= N; i++) {
      const t = i / N, y = ys[k] === 'deck' ? sheer(t) : ys[k];
      pos.push(side * hullWidth(t, y), y, -hullF(t, y));
    }
    const row = N + 1, half = row * ys.length;
    for (const o of [0, half]) for (let k = 0; k < ys.length - 1; k++) for (let i = 0; i < N; i++) {
      const a = o + k * row + i, b = a + 1, c = a + row, d = c + 1;
      if (o) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
    const cap = pos.length / 3;                               // transom, with its own corners so the edge stays sharp
    for (const y0 of ys) { const y = y0 === 'deck' ? sheer(0) : y0, w = hullWidth(0, y), z = -hullF(0, y); pos.push(-w, y, z, w, y, z); }
    for (let k = 0; k < ys.length - 1; k++) { const a = cap + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return [g, color];
  }

  const glow = { mats: [] };                                 // windows that light up after dark
  const S = Mat.SURF;

  /** Railing through a list of [x, y, z] points. */
  function rail(b, pts, color = '#f4f2ea', gap = 2.6) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [p, q] = [pts[i], pts[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), n = Math.max(1, Math.round(L / gap));
      for (const h of [0.6, 1.15]) b.beam([p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]], 0.11, color);
      for (let k = 0; k <= n; k++) { const t = k / n; b.box(0.11, 1.15, 0.11, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + 0.57, p[2] + (q[2] - p[2]) * t, color); }
    }
  }
  /** Upright prism over a plan outline of [x, z] points. */
  function prism(b, plan, y, h, color) {
    const s = new T.Shape(plan.map(([x, z]) => new T.Vector2(x, -z)));
    b.add(new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), color, 0, y, 0);
  }

  /** Darken what was added since vertex `from`; k(x, y, z) is the brightness left. */
  function shade(b, from, k) { for (let i = from * 3; i < b.p.length; i += 3) { const f = k(b.p[i], b.p[i + 1], b.p[i + 2]); for (let j = 0; j < 3; j++) b.c[i + j] *= f; } }

  /** Exhaust pipe leaning aft: rusty steel with weld flanges, black with soot towards the open end. */
  function exhaust(b, x, y, z, r, h) {
    const a = 0.2, at = d => [x, y + Math.cos(a) * d, z + Math.sin(a) * d], from = b.p.length / 3, tube = (r0, r1, d0, d1, c, open = true) => b.add(new T.CylinderGeometry(r1, r0, d1 - d0, 20, 6, open), c, ...at((d0 + d1) / 2), a);
    b.surf(S.worn); tube(r, r, -0.8, h, '#9a7560'); tube(r * 1.14, r * 1.14, 0.3, 0.42, '#8d8078', false); tube(r * 1.12, r * 1.12, h * 0.55, h * 0.55 + 0.1, '#8d8078'); tube(r * 1.07, r * 1.07, h - 0.16, h, '#7d6a5c');
    b.add(new T.RingGeometry(r * 0.84, r * 1.07, 20).rotateX(-Math.PI / 2), '#6d5a4e', ...at(h), a); shade(b, from, (px, py) => 1 - 0.78 * Math.max(0, Math.min(1, (py - y - h * 0.35) / (h * 0.6)))); b.surf(S.plain); tube(r * 0.84, r * 0.84, h - 1.4, h, '#14110f'); b.add(new T.CircleGeometry(r * 0.84, 20).rotateX(-Math.PI / 2), '#050505', ...at(h - 1.2), a);
  }

  /** Deck machinery on a bed: chain wheel, rope drum and warping end on one shaft. `sd` is the outboard side. */
  function windlass(b, x, y, z, sd) {
    const Q = Math.PI / 2, disc = (r, w, u, c, n = 24) => b.cyl(r, r, w, x + sd * u, y, z, c, n, 0, Q), green = '#5f8a72', yellow = '#e2b23c', d = y - 1.7;      // d: the deck
    b.surf(S.paint).box(5.6, 0.3, 3.6, x, d + 0.15, z, '#7a8488'); for (const o of [-1.5, 1.5]) b.box(5.6, 0.45, 0.4, x, d + 0.45, z + o, '#6c767a');
    for (const u of [-2.35, -0.2, 1.75]) b.box(0.3, 1.5, 1.3, x + sd * u, d + 0.95, z, green).cyl(0.45, 0.45, 0.42, x + sd * u, y, z, green, 14, 0, Q);
    disc(0.2, 5.6, 0, '#9aa09d', 10); disc(0.72, 1.7, -1.25, green); for (const u of [-2.1, -0.42]) { disc(1.12, 0.12, u, yellow, 28); disc(0.5, 0.18, u, green); } b.surf(S.concrete); for (let k = 0; k < 9; k++) disc(0.86, 0.15, -1.92 + k * 0.17, k % 2 ? '#d8c390' : '#b39a62', 20);
    b.surf(S.paint); disc(0.8, 0.55, 0.75, green); for (const u of [0.4, 1.1]) { disc(1.12, 0.16, u, yellow, 28); for (let k = 0; k < 8; k++) { const t = k * 0.785; b.box(0.24, 0.2, 0.2, x + sd * u, y + Math.cos(t) * 0.86, z + Math.sin(t) * 0.86, '#6d5a24', 0, t); } } disc(1.02, 0.3, 1.38, '#5a4a40', 28);
    b.cyl(0.4, 0.62, 0.85, x + sd * 2.45, y, z, '#a7aba6', 18, 0, sd * Q).box(1.1, 1.5, 1.2, x - sd * 1.6, d + 1, z + 1.65, green).cyl(0.42, 0.42, 1.1, x - sd * 0.6, d + 1.1, z + 1.75, yellow, 16, 0, Q).surf(S.plain);
    for (let k = 0; k < 9; k++) { const t = k / 8, r = k % 2; b.box(r ? 0.34 : 0.12, r ? 0.12 : 0.34, 0.56, x + sd * 0.75, y + 0.85 - 2.2 * t, z - 0.3 - 3 * t, '#4a3d35', 0, -0.63); } b.surf(S.paint).cyl(0.55, 0.7, 0.35, x + sd * 0.75, d + 0.15, z - 3.4, '#6c767a', 14).surf(S.plain);
  }

  /** Foremast: rusty white tube with weld bands, ladder, railed platform, yard with lights, and stays. */
  function foremast(b, y0, z) {
    const white = '#f4f1e8', grey = '#8f9592', R = y => 0.58 - (y - y0) * 0.022; b.surf(S.paint); b.add(new T.CylinderGeometry(R(y0 + 13), R(y0), 13, 24, 1), white, 0, y0 + 6.5, z).cyl(0.95, 1, 0.22, 0, y0 + 0.11, z, '#b9b5aa', 20);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; b.beam([Math.sin(a) * 0.9, y0 + 0.2, z + Math.cos(a) * 0.9], [Math.sin(a) * 0.55, y0 + 1.1, z + Math.cos(a) * 0.55], 0.1, white); } for (const y of [3.1, 6.2, 9.4]) b.cyl(R(y0 + y) + 0.05, R(y0 + y) + 0.05, 0.12, 0, y0 + y, z, '#cfcabd', 24);
    b.surf(S.plain); for (const x of [-0.24, 0.24]) b.beam([x, y0 + 0.3, z + 0.82], [x, y0 + 12.4, z + 0.56], 0.06, grey); for (let y = 0.6; y < 12.4; y += 0.38) b.box(0.48, 0.05, 0.05, 0, y0 + y, z + 0.82 - y * 0.021, grey);
    const P = y0 + 8.4; b.surf(S.paint).box(2.6, 0.14, 2.2, 0, P, z - 0.2, white); for (const x of [-1, 1]) b.beam([x, P, z - 0.6], [x * 0.2, P - 1.1, z - 0.2], 0.1, white); b.surf(S.plain); rail(b, [[-1.25, P, z + 0.85], [-1.25, P, z - 1.25], [1.25, P, z - 1.25], [1.25, P, z + 0.85]], white, 1.2);
    b.surf(S.paint).add(new T.CylinderGeometry(0.1, 0.1, 5.2, 10).rotateZ(Math.PI / 2), white, 0, y0 + 11, z); for (const x of [-1, 1]) b.beam([x * 2, y0 + 11, z], [x * 0.3, y0 + 10.2, z], 0.08, white); b.surf(S.plain);
    for (const x of [-2.3, 2.3]) b.cyl(0.34, 0.24, 0.4, x, y0 + 10.75, z - 0.15, '#33403f', 12, 0.7).cyl(0.3, 0.3, 0.04, x, y0 + 10.58, z - 0.28, '#e9eef0', 12, 0.7); b.cyl(0.2, 0.2, 0.42, 0, y0 + 13.3, z, '#33403f', 12).cyl(0.24, 0.24, 0.06, 0, y0 + 13.55, z, '#33403f', 12).cyl(0.17, 0.17, 0.3, 0, P + 1.5, z - 1.3, '#33403f', 12).cyl(0.12, 0.3, 0.9, 0.9, P + 0.5, z - 0.9, '#c8a23a', 12, -1.3);
    for (const [x, f] of [[-6.5, 6], [6.5, 6]]) b.beam([0, y0 + 11.8, z], [x, y0 + 0.1, z + f], 0.05, '#5a5f60').cyl(0.09, 0.09, 0.7, x * 0.95, y0 + 0.6, z + f * 0.95, '#a7aba6', 8);
  }

  /** Enclosed lifeboat, bow forward, hanging in its gravity davits with a boarding platform inboard. */
  function lifeboat(b, sd) {
    const X = sd * 12.6, Y = 16.5, Z = 72, orange = '#f07a1e', n = 22, m = 14, white = '#f1efe7', grey = '#8f9592', B = (w, h, d, x, y, z, c, ...r) => b.box(w, h, d, X + x, Y + y, Z + z, c, ...r);
    const beam = s => 1.45 * Math.pow(1 - Math.pow(Math.abs(s), s < 0 ? 2.5 : 4), s < 0 ? 0.62 : 0.5), low = s => 1.25 * (1 - 0.5 * Math.pow(Math.abs(s), 3)), high = s => 1.2 * Math.pow(1 - Math.pow(Math.abs(s), 3.2), 0.6);      // s: -1 bow, 1 stern
    const loft = (h, pow, c, k = 1) => { const p = [], idx = []; for (let i = 0; i <= n; i++) { const s = -Math.cos(i / n * Math.PI) * 0.999; for (let j = 0; j <= m; j++) { const a = j / m * Math.PI, q = v => Math.sign(v) * Math.pow(Math.abs(v), pow); p.push(X + q(Math.cos(a)) * beam(s) * k, Y + h(s) * q(Math.sin(a)), Z + s * 4.2 * k); if (i && j) { const o = i * (m + 1) + j; idx.push(o - m - 2, o - 1, o, o - m - 2, o, o - m - 1); } } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal, mid = n / 2 * (m + 1) + m / 2; if (N.getY(mid) * h(0) < 0) for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; b.add(g, c); };
    const from = b.p.length / 3; b.surf(S.concrete); loft(s => -low(s), 0.85, orange); loft(high, 0.72, orange, 0.97); shade(b, from, (x, y) => y < Y - 0.75 ? 0.62 : 1);
    b.surf(S.plain); for (const o of [-1, 1]) for (let i = 0; i < 20; i++) { const s = -0.97 + i * 0.097, t = s + 0.097, P = (v, y, k) => [X + o * beam(v) * k, Y + y, Z + v * 4.2]; b.beam(P(s, 0, 1.02), P(t, 0, 1.02), 0.17, '#2b2d2e'); if (i % 2 && i < 18) { const c = P((s + t) / 2, -0.62, 1.04); b.beam(P(s, -0.2, 1.04), c, 0.04, '#ece6d2').beam(c, P(t, -0.2, 1.04), 0.04, '#ece6d2'); } if (i % 4 === 1) b.beam(P(s, 0.22, 0.995), P(t, 0.22, 0.995), 0.1, '#e8ecec'); }
    B(1.5, 0.75, 1.7, 0, 1.4, 2, orange); B(1.7, 0.1, 1.9, 0, 1.8, 2, orange); B(1.54, 0.36, 1.4, 0, 1.45, 2, '#1c272c'); B(1.2, 0.36, 1.74, 0, 1.45, 2, '#1c272c'); for (const z of [1.45, 2, 2.55]) B(1.56, 0.4, 0.1, 0, 1.45, z, orange);            // steering position
    for (const o of [-1, 1]) { for (const z of [-2.2, -1.3]) B(0.1, 0.3, 0.5, o * 1.24, 0.66, z, '#1c272c', 0, 0, o * 0.35); B(0.1, 0.85, 1, o * 1.28, 0.55, 0.3, '#d9651a', 0, 0, o * 0.28); B(0.14, 0.08, 0.3, o * 1.36, 0.5, 0.05, '#2b2d2e'); }
    B(0.9, 0.12, 0.8, 0, 1.16, -1.9, '#d9651a'); B(0.12, 0.3, 6.4, 0, -1.28, 0.2, '#6d4a34'); b.cyl(0.42, 0.42, 0.3, X, Y - 0.85, Z + 4, '#33403f', 16, Math.PI / 2); B(0.08, 0.8, 0.45, 0, -0.75, 4.3, '#33403f');
    for (const o of [-0.85, 0.85]) b.beam([X + o, Y + 1.12, Z - 2.7], [X + o, Y + 1.12, Z - 0.4], 0.05, '#e8ecec');
    for (const z of [-2.9, 3.1]) {                             // one davit: I-section arm curving out over the hook
      const q = Z + z, at = (x, y) => [sd * x, y, q], arm = [[9.4, 9], [9.4, 14.2], [9.7, 16.6], [10.4, 18.5], [11.5, 19.6], [12.75, 19.9]]; b.surf(S.paint); for (let i = 0; i < 5; i++) { const [p, r] = [arm[i], arm[i + 1]]; for (const o of [-0.2, 0.2]) b.beam([sd * p[0], p[1], q + o], [sd * r[0], r[1], q + o], 0.16, white); b.beam(at(...p), at(...r), 0.3, '#dcd8cc'); }
      b.beam(at(10.8, 9), at(9.6, 14), 0.3, white).box(2.6, 0.25, 1, sd * 10.1, 9.2, q, '#6c767a').beam(at(9.7, 15.2), at(11.3, 15.5), 0.24, white).box(0.4, 0.7, 0.8, sd * 11.3, 15.7, q, '#2b2d2e').surf(S.plain);
      b.cyl(0.34, 0.34, 0.18, sd * 12.62, 19.6, q, '#d9a62e', 16, Math.PI / 2).cyl(0.26, 0.26, 0.18, sd * 10.2, 18.6, q, '#d9a62e', 16, Math.PI / 2).box(0.34, 0.5, 0.3, X, Y + 1.75, q, '#d9a62e').cyl(0.09, 0.09, 0.9, X, Y + 1.15, q, grey, 8); for (const o of [-0.12, 0.12]) b.beam([X + o, 19.6, q], [X + o * 0.8, Y + 1.8, q], 0.05, '#2f3334'); b.beam(at(12.5, 19.9), at(10.2, 18.9), 0.05, '#2f3334').beam(at(10, 18.6), at(9.2, 11, q), 0.05, '#2f3334');
    }
    b.surf(S.paint).box(2, 0.16, 5.4, sd * 9.8, 14.9, Z + 0.1, grey).cyl(0.42, 0.42, 1.3, sd * 9.4, 10.6, Z + 0.1, '#5f8a72', 16, Math.PI / 2).box(1.2, 1.1, 1.6, sd * 9.4, 9.6, Z + 0.1, '#6c767a').surf(S.plain); rail(b, [[sd * 8.85, 14.98, Z - 2.6], [sd * 8.85, 14.98, Z + 2.8]], white, 1.8);
    for (const o of [-0.22, 0.22]) b.beam([sd * 8.9, 9, Z + 1.6 + o], [sd * 8.9, 15.9, Z + 1.6 + o], 0.07, grey); for (let y = 9.4; y < 15; y += 0.4) b.box(0.06, 0.05, 0.44, sd * 8.9, y, Z + 1.6, grey);
  }

  /** Stores crane: pedestal, slewing house with cab, box jib raised by a ram, hook on its wires. */
  function storesCrane(b, x, y, z) {
    const yellow = '#e6b035', H = y + 10.5, e = 0.36, at = (d, o = 0, k = 0) => [x + o, H + 1 + d * Math.sin(e) + k * Math.cos(e), z + d * Math.cos(e) - k * Math.sin(e)]; b.surf(S.paint).cyl(0.62, 0.8, 10, x, y + 5, z, '#f1efe7', 20).cyl(1.05, 1.05, 0.25, x, y + 0.12, z, '#b9b5aa', 20); for (const k of [3.2, 6.6]) b.cyl(0.8, 0.8, 0.12, x, y + k, z, '#cfcabd', 20);
    b.cyl(0.95, 0.95, 0.3, x, H - 0.4, z, '#6c767a', 24).cyl(0.88, 0.88, 0.2, x, H - 0.15, z, yellow, 24).box(1.5, 1.7, 1.5, x, H + 0.75, z, yellow).box(1.2, 0.9, 0.9, x, H + 0.6, z - 1.05, '#7a8488');
    b.box(0.9, 1.5, 1.2, x + 1.15, H + 0.75, z + 0.2, yellow).surf(S.plain).box(0.94, 0.75, 1.05, x + 1.17, H + 1.05, z + 0.24, '#1c272c').box(0.8, 0.75, 1.26, x + 1.15, H + 1.05, z + 0.2, '#1c272c').surf(S.paint);
    const L = 11.5, hw = d => 0.4 - 0.016 * d, hh = d => 0.46 - 0.024 * d, p = [], ring = d => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([o, k]) => at(d, o * hw(d), k * hh(d) + 0.35)), a = ring(0), c = ring(L); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; for (const v of [a[i], a[j], c[j], a[i], c[j], c[i]]) p.push(...v); } for (const r of [a, c]) for (const i of [0, 1, 2, 0, 2, 3]) p.push(...r[i]); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
    { const N = g.attributes.normal, V = g.attributes.position; for (let i = 0; i < V.count; i++) { const d = i < 24 ? L * (V.getZ(i) > z + 5 ? 1 : 0) : i < 30 ? 0 : L, o = at(d, 0, 0.35), t = i < 24 ? 1 : 0; if (t && (V.getX(i) - o[0]) * N.getX(i) + (V.getY(i) - o[1]) * N.getY(i) + (V.getZ(i) - o[2]) * N.getZ(i) < 0) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); } } b.add(g, yellow);      // jib, tapering outwards
    b.beam([x, H + 0.1, z + 0.75], at(3.1, 0, 0.1), 0.34, yellow).surf(S.plain).beam([x, H + 0.1, z + 0.75], at(4.6, 0, 0), 0.18, '#c9cdcb'); for (const d of [2.5, 5, 7.5]) b.beam(at(d, -hw(d) - 0.02, 0.35 + hh(d)), at(d, hw(d) + 0.02, 0.35 + hh(d)), 0.09, '#8a6a20');
    const T0 = at(L - 0.1, 0, 0.35), hook = T0[1] - 3.2; b.cyl(0.38, 0.38, 0.16, ...T0, '#33403f', 16, 0, Math.PI / 2); for (const o of [-0.1, 0.1]) b.beam([x + o, T0[1], T0[2] + 0.3], [x + o, hook, T0[2] + 0.3], 0.05, '#2f3334'); b.beam(at(0.6, 0, 1), at(L, 0, 0.8), 0.05, '#2f3334').box(0.45, 0.7, 0.35, x, hook, T0[2] + 0.3, '#c8332b').add(new T.TorusGeometry(0.2, 0.06, 8, 14, 4.4), '#2b2d2e', x, hook - 0.55, T0[2] + 0.3, 0, 0, 2.6);
    for (const o of [-0.22, 0.22]) b.beam([x + o, y, z - 0.95], [x + o, H - 0.5, z - 0.95], 0.06, '#8f9592'); for (let k = 0.4; k < 10; k += 0.4) b.box(0.44, 0.05, 0.05, x, y + k, z - 0.95, '#8f9592');
  }

  /** What lies on the deck of a tanker: pipes down the middle, the manifold with its two hose cranes, tank hatches, vents and a catwalk to the bow. */
  function tankDeck(b, kind) {
    const D = 9.1, Q = Math.PI / 2, pipe = ['#c9ccc6', '#b9bdb8', '#d9a62e', '#c9ccc6', '#a9524a'], tank = '#9a5a48', white = '#f1efe7'; b.surf(S.steel);
    for (let z = 38; z > -72; z -= 18) b.box(28 - Math.max(0, -z - 45) * 0.34, 0.55, 0.5, 0, D + 0.25, z, tank);                                        // frames across the deck, over the bulkheads
    pipe.forEach((c, i) => b.cyl(i === 2 ? 0.28 : 0.42, i === 2 ? 0.28 : 0.42, 112, -3.4 + i * 1.15, D + 1.5, -14, c, 10, Q)); for (let z = 40; z > -70; z -= 7) b.box(6.4, 0.25, 0.3, -1.1, D + 0.95, z, '#7c8180').box(0.25, 1, 0.3, -3.9, D + 0.5, z, '#7c8180').box(0.25, 1, 0.3, 1.8, D + 0.5, z, '#7c8180');
    b.box(1.5, 0.14, 118, 3.9, D + 2.4, -17, '#8d918d'); for (let z = 41; z > -76; z -= 8) b.box(0.22, 2.4, 0.22, 3.2, D + 1.2, z, white).box(0.22, 2.4, 0.22, 4.6, D + 1.2, z, white); b.surf(S.plain); for (const x of [3.2, 4.6]) rail(b, [[x, D + 2.45, 41], [x, D + 2.45, -76]], white, 4); b.surf(S.steel);
    for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) { const z = 29 - i * 18, x = sd * (i > 4 ? 6.8 : 9); b.cyl(1.05, 1.05, 1.1, x, D + 0.55, z, tank, 16).cyl(1.2, 1.2, 0.16, x, D + 1.18, z, '#c9ccc6', 16).cyl(0.16, 0.16, 3.6, x + sd * 2.4, D + 1.8, z + 4, white, 8).cyl(0.36, 0.3, 0.6, x + sd * 2.4, D + 3.8, z + 4, '#c8332b', 10).box(1.4, 0.9, 1.1, x - sd * 2.6, D + 0.45, z - 5, '#5f8a72'); }
    /* manifold amidships: pipes out to both sides over a drip tray, and the cranes that lift the hoses */
    for (const sd of [-1, 1]) { b.box(6, 0.7, 12, sd * 11, D + 0.35, -8, '#7c8180'); for (let k = 0; k < 5; k++) b.cyl(0.38, 0.38, 12.5, sd * 7.4, D + 1.5, -12.4 + k * 2.2, pipe[k], 10, 0, Q).cyl(0.62, 0.62, 0.22, sd * 13.6, D + 1.5, -12.4 + k * 2.2, '#c8332b', 14, 0, Q); }
    for (const sd of [-1, 1]) { const x = sd * 6.6, z = 1.5; b.cyl(0.75, 0.95, 8.5, x, D + 4.2, z, white, 16).box(2.2, 2, 2.6, x, D + 9, z, white).beam([x, D + 9.6, z], [x, D + 12, z - 17], 0.9, white).beam([x, D + 5.6, z - 0.8], [x, D + 10.6, z - 8], 0.4, '#8f9592').beam([x, D + 12, z - 16.6], [x, D + 7.6, z - 16.6], 0.1, '#23292b').box(0.6, 0.8, 0.6, x, D + 7.4, z - 16.6, '#d9a62e'); }
    if (kind > 1) for (const sd of [-1, 1]) { const x = sd * 5.6, z = -51; b.cyl(2.5, 2.5, 19, x, D + 5.2, z, white, 24, Q).add(new T.SphereGeometry(2.5, 24, 12).scale(1, 1, 0.5), white, x, D + 5.2, z - 9.5).add(new T.SphereGeometry(2.5, 24, 12).scale(1, 1, 0.5), white, x, D + 5.2, z + 9.5); for (const o of [-6, 6]) b.box(4.4, 3, 1, x, D + 1.6, z + o, tank); }
    /* where the helicopter may lower people */ b.surf(S.plain); b.cyl(4.4, 4.4, 0.06, 0, D + 0.95, -68, '#5c8a4e', 32).add(new T.RingGeometry(3.6, 4.1, 32).rotateX(-Q), '#e8c84a', 0, D + 1.02, -68); for (const x of [-0.9, 0.9]) b.box(0.4, 0.05, 2.8, x, D + 1.02, -68, white); b.box(1.8, 0.05, 0.4, 0, D + 1.02, -68, white);
  }

  /** Small bulk ship, 66 m, that carries sand and gravel: one long open hold, a digger on rails and the house right aft. */
  function bulker({ hull = '#1f4063', name = 1 } = {}) {
    const G = new T.Group(), b = new Builder(), R = rng(66), L = 66, B = 12, out = (k, L1 = L) => { const s = new T.Shape(), w = B / 2 * k; s.moveTo(-w * 0.8, -L1 / 2); s.lineTo(w * 0.8, -L1 / 2); s.lineTo(w, -L1 / 2 + 5); s.lineTo(w, L1 * 0.29); s.quadraticCurveTo(w * 0.95, L1 * 0.42, 0, L1 / 2); s.quadraticCurveTo(-w * 0.95, L1 * 0.42, -w, L1 * 0.29); s.lineTo(-w, -L1 / 2 + 5); s.closePath(); return s; }, lay = (s, y, h, c) => b.add(new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2), c, 0, y, 0);
    b.surf(S.steel); lay(out(0.98, 64.5), -2, 2.9, '#8a2b24'); lay(out(1), 0.9, 2.5, hull); lay(out(1.01, 66.3), 3.2, 0.35, '#e9e6dc'); lay(out(0.98, 65.6), 3.5, 0.1, '#6e7f78');
    const bow = [[-5.9, 3.4, -19], [-4.9, 3.4, -25], [-2.7, 3.4, -30], [0, 3.4, -33.2], [2.7, 3.4, -30], [4.9, 3.4, -25], [5.9, 3.4, -19]]; bow.slice(1).forEach((q, i) => { const p = bow[i], g = new T.BufferGeometry(), v = []; for (const o of [0, 0.12]) { const a = [p[0], 3.4, p[2] + o], c = [q[0], 3.4, q[2] + o], d = [q[0] * 1.06, 6, q[2] * 1.03 + o], e = [p[0] * 1.06, 6, p[2] * 1.03 + o]; v.push(...(o ? [...a, ...d, ...c, ...a, ...e, ...d] : [...a, ...c, ...d, ...a, ...d, ...e])); } g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); b.add(g, hull); }); b.box(8.4, 0.3, 8, 0, 4.6, -23.4, '#6e7f78');
    /* the hold, with heaps of gravel in it */ for (const x of [-4.5, 4.5]) b.box(0.35, 1.9, 36, x, 4.5, -1, '#b5472f'); for (const z of [-19, 17]) b.box(9.3, 1.9, 0.35, 0, 4.5, z, '#b5472f'); b.surf(S.ground).box(8.7, 0.6, 35.6, 0, 4, -1, '#8b8577'); for (let i = 0; i < 6; i++) b.add(new T.ConeGeometry(4, 2.4, 9).scale(1, 1, 1.1), ['#9a9384', '#8b8577', '#a49c8c'][i % 3], (R() - 0.5) * 1.2, 4.9 + R() * 0.4, -16 + i * 6);
    /* the digger on its travelling bridge */ b.surf(S.steel); for (const x of [-4.9, 4.9]) b.box(0.5, 2.4, 3, x, 5.5, 9, '#d9a62e'); b.box(10.4, 0.7, 3.6, 0, 6.9, 9, '#d9a62e').box(2.8, 2.4, 3.4, 0, 8.5, 9.4, '#e2b23c').box(1.2, 1.7, 1.5, -0.7, 8.7, 7.3, '#22343c').beam([0.8, 8.6, 7.8], [0.8, 12.6, 2.6], 0.55, '#e2b23c').beam([0.8, 12.6, 2.6], [0.8, 7.2, -1.6], 0.45, '#e2b23c').box(1.5, 1, 1.3, 0.8, 6.8, -1.7, '#3a3d3e');
    /* the house */ b.box(10.4, 2.7, 9.6, 0, 4.9, 24.6, '#f1efe7').box(9.4, 2.6, 8, 0, 7.55, 24.8, '#f1efe7').box(8.6, 2.6, 6.6, 0, 10.15, 24.4, '#f1efe7').box(9.8, 0.25, 7.6, 0, 11.55, 24.3, '#e2e0d6').box(2.6, 3.4, 2.6, 0, 11, 29.4, '#c9542c').surf(S.plain).box(8.7, 1.05, 6.7, 0, 10.6, 24.4, '#1d2a30'); for (const y of [5.2, 7.8]) for (const x of [-3, -1, 1, 3]) b.box(0.8, 0.9, 0.12, x, y, y < 6 ? 19.78 : 20.78, '#1d2a30'); for (const sd of [-1, 1]) for (const z of [22, 25, 28]) b.box(0.12, 0.9, 0.8, sd * 5.22, 5.2, z, '#1d2a30');
    b.cyl(0.14, 0.2, 6, 0, 14.4, 24, '#f1efe7', 8).box(3.4, 0.16, 0.16, 0, 15.6, 24, '#f1efe7').box(2.6, 0.3, 0.3, 0, 13.4, 22.8, '#e9e6dc').cyl(0.15, 0.22, 6.4, 0, 7.8, -25, '#f1efe7', 8); for (const sd of [-1, 1]) b.surf(S.steel).cyl(0.75, 0.75, 4.2, sd * 4.6, 7.6, 29, '#e8702a', 10, Math.PI / 2); b.surf(S.plain); rail(b, [[-5.7, 3.6, 18], [-5.7, 3.6, 31], [5.7, 3.6, 31], [5.7, 3.6, 18]], '#f0ede2', 2.5); rail(b, [[-5.7, 3.5, -18], [-5.7, 3.5, 18]], '#f0ede2', 3); rail(b, [[5.7, 3.5, -18], [5.7, 3.5, 18]], '#f0ede2', 3);
    G.add(b.mesh()); return G;
  }

  /** Floating oil rig, seen from the side: two hulls under water, six columns, a deck of two floors 26 m up, the derrick over the well, a crane on each side,
   *  white cabins under the helicopter deck, and the boom with the flame. Nose, with the helicopter deck, towards -z. */
  function rig() {
    const G = new T.Group(), b = new Builder(), R = rng(27), yel = '#e0a52c', grey = '#8d979b', white = '#f1efe7', red = '#b5402c', D = 26, T1 = 35, lat = (p, q, w0, w1, n, t, c) => { const V = new T.Vector3(...q).sub(new T.Vector3(...p)).normalize(), U = Math.abs(V.y) > 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0), A = new T.Vector3().crossVectors(V, U).normalize(), C = new T.Vector3().crossVectors(V, A), at = (i, k) => { const w = (w0 + (w1 - w0) * k) / 2, u = [-1, 1, 1, -1][i % 4] * w, v = [-1, -1, 1, 1][i % 4] * w; return [0, 1, 2].map(j => p[j] + (q[j] - p[j]) * k + A.getComponent(j) * u + C.getComponent(j) * v); }; for (let i = 0; i < 4; i++) { b.beam(at(i, 0), at(i, 1), t, c); for (let k = 0; k < n; k++) { b.beam(at(i + (k % 2), k / n), at(i + 1 - (k % 2), (k + 1) / n), t * 0.55, c); b.beam(at(i, (k + 1) / n), at(i + 1, (k + 1) / n), t * 0.55, c); } } };
    b.surf(S.steel); for (const x of [-29, 29]) { b.box(13, 5, 86, x, -5.5, 0, '#8a3a2c'); for (const z of [-30, 0, 30]) { const r = z ? 5.6 : 4.4; b.cyl(r, r, 9.4, x, -1.3, z, '#8a3a2c', 24).cyl(r, r, D - 3.4, x, 3.4 + (D - 3.4) / 2, z, yel, 24).cyl(r + 0.12, r + 0.12, 1.4, x, 3.4, z, '#23282a', 24); if (z) for (let y = 6; y < D; y += 5) b.cyl(r + 0.08, r + 0.08, 0.3, x, y, z, '#b98a2a', 24); } }
    for (const z of [-30, 30]) { b.cyl(1.3, 1.3, 58, 0, 13, z, yel, 12, 0, Math.PI / 2); for (const sd of [-1, 1]) b.beam([sd * 25, 14, z], [0, D, z], 1.7, yel); } for (const x of [-29, 29]) for (const sd of [-1, 1]) b.beam([x, 13, sd * 25], [x, D, sd * 5], 1.4, yel);
    /* two floors: machinery below, open deck above */ b.box(72, 1.2, 76, 0, D, 0, '#5d6468').box(74, 1, 78, 0, T1, 0, '#6d7477'); b.surf(S.cladding); b.box(66, 7.8, 30, 0, D + 4.5, 20, grey).box(30, 7.8, 32, -17, D + 4.5, -16, '#9aa3a5').box(22, 7.8, 32, 20, D + 4.5, -18, white); b.surf(S.steel); for (let x = -36; x <= 36; x += 9) for (const z of [-37.6, 37.6]) b.box(0.7, 8, 0.7, x, D + 4.6, z, yel); for (let z = -28; z <= 28; z += 9.3) for (const x of [-35.6, 35.6]) b.box(0.7, 8, 0.7, x, D + 4.6, z, yel);
    b.surf(S.plain); for (const y of [D + 0.6, T1 + 0.5]) { const e = y > 30 ? [36.6, 38.6] : [35.8, 37.8]; rail(b, [[-e[0], y, -e[1]], [e[0], y, -e[1]], [e[0], y, e[1]], [-e[0], y, e[1]], [-e[0], y, -e[1]]], yel, 4); }
    for (let k = 0; k < 26; k++) { const x = -34 + R() * 68; b.box(2 + R() * 4, 1 + R() * 2.4, 0.5, x, D + 2 + R() * 5, k % 2 ? 35.3 : -34.3, ['#c8332b', '#5f8a72', '#c9ccc6', '#4d7f99'][k % 4]); }
    /* the derrick on its floor, over the well */ b.surf(S.steel).box(20, 6, 20, 0, T1 + 3.4, 6, '#59646a').box(22, 0.5, 22, 0, T1 + 6.6, 6, grey); lat([0, T1 + 6.8, 6], [0, T1 + 58, 6], 13, 3.6, 9, 0.62, red); b.box(5, 0.5, 5, 0, T1 + 58, 6, white).box(2.4, 3, 1.6, 0, T1 + 60, 6, grey).box(5.6, 9, 0.6, 0, T1 + 12, 12.6, '#c9ccc6').box(3, 4, 2, 0, T1 + 30, 6, yel).cyl(0.35, 0.35, 23, 0, T1 + 18, 6, '#3a3d3e', 8); b.box(9, 0.3, 4, 0, T1 + 36, 6, grey); for (let i = 0; i < 7; i++) b.cyl(0.18, 0.18, 27, -3.6 + i * 0.5, T1 + 20.5, 9.4, '#6a5a50', 6);
    b.cyl(0.9, 0.9, D + 8, 0, (D - 8) / 2, 6, '#59646a', 14); for (const [x, z] of [[-2.4, 4], [2.4, 4], [-2.4, 8], [2.4, 8]]) b.cyl(0.4, 0.4, D + 6, x, (D - 6) / 2, z, '#7c8180', 10);
    /* pipe rack, tanks and containers on deck */ for (let i = 0; i < 16; i++) b.cyl(0.35, 0.35, 24, -27 + i * 0.8, T1 + 1 + (i % 3) * 0.7, 2, i % 4 ? '#7a5f52' : '#8f9592', 6, Math.PI / 2); for (const [x, z, r, h, c] of [[24, 28, 3.4, 9, white], [16, 29, 3.4, 9, white], [30, 20, 2.4, 7, '#c9ccc6'], [-28, 30, 3, 6, '#c9ccc6'], [-20, 30, 3, 6, '#c9ccc6']]) b.cyl(r, r, h, x, T1 + h / 2 + 0.5, z, c, 20).add(new T.SphereGeometry(r, 20, 8, 0, 7, 0, Math.PI / 2).scale(1, 0.35, 1), c, x, T1 + h + 0.5, z); b.surf(S.cladding); for (let i = 0; i < 9; i++) b.box(2.5, 2.6, 6.1, 16 + (i % 5) * 3.1, T1 + 1.8 + (i > 4 ? 2.6 : 0), 14, ['#2f6f9e', '#c8542c', '#5f8a72', '#e2b23c', '#c9ccc6'][(i * 3) % 5]);
    /* cabins, and the round-cornered helicopter deck out over the nose */ b.surf(S.steel); for (let k = 0; k < 4; k++) { b.box(40, 3.4, 15 - k, 4, T1 + 2.3 + k * 3.5, -29 + k * 0.5, white).box(41.4, 0.25, 16.6 - k, 4, T1 + 4.1 + k * 3.5, -29 + k * 0.5, grey); b.surf(S.plain); for (let i = 0; i < 11; i++) { b.box(1.5, 1.1, 0.16, -12.6 + i * 3.3, T1 + 2.6 + k * 3.5, -36.54 + k * 1, '#22343c'); if (i < 4) for (const x of [-16.06, 24.06]) b.box(0.16, 1.1, 1.5, x, T1 + 2.6 + k * 3.5, -34 + i * 3.4, '#22343c'); } b.surf(S.steel); }
    const H = T1 + 16.4, hx = 4, hz = -41, oct = r => Array.from({ length: 8 }, (_, i) => [hx + Math.cos((i + 0.5) * Math.PI / 4) * r, hz + Math.sin((i + 0.5) * Math.PI / 4) * r]); prism(b, oct(13), H, 0.6, '#3f6b58'); prism(b, oct(14.4), H - 0.15, 0.12, '#5a5f60'); b.surf(S.plain).add(new T.RingGeometry(6.2, 6.9, 36).rotateX(-Math.PI / 2), '#e8c84a', hx, H + 0.66, hz).add(new T.RingGeometry(11.2, 11.6, 8, 1, Math.PI / 8).rotateX(-Math.PI / 2), white, hx, H + 0.66, hz); for (const x of [-1.6, 1.6]) b.box(0.8, 0.06, 5.4, hx + x, H + 0.66, hz, white); b.box(3.4, 0.06, 0.8, hx, H + 0.66, hz, white); b.surf(S.steel); for (const x of [-8, 0, 8]) b.beam([hx + x, H, hz - 8], [hx + x, T1 + 2, -37], 0.8, white).beam([hx + x, H, hz + 2], [hx + x, T1 + 10, -36], 0.5, white);
    /* a crane on each side */ for (const [x, z, a, up] of [[-33, -8, -2.5, 0.75], [33, 6, 0.8, 0.5]]) { const L = 42, e = [x + Math.sin(a) * Math.cos(up) * L, T1 + 17 + Math.sin(up) * L, z - Math.cos(a) * Math.cos(up) * L], m = [x - Math.sin(a) * 3, T1 + 24, z + Math.cos(a) * 3]; b.cyl(2, 2.3, 15, x, T1 + 7.5, z, white, 18).box(5, 4.6, 6.4, x, T1 + 17, z, yel, -a).box(2, 2.4, 2, x + Math.cos(a) * 3, T1 + 17, z + Math.sin(a) * 3, '#22343c', -a); lat([x, T1 + 17, z], e, 2.4, 1.1, 12, 0.32, yel); b.beam([x, T1 + 19, z], m, 0.6, yel).beam(m, e, 0.14, '#3a3d3e').beam(e, [e[0], e[1] - 18, e[2]], 0.14, '#3a3d3e').box(1, 1.8, 1, e[0], e[1] - 18, e[2], yel); }
    /* the boom with the flame, out over the water at the back */ lat([-26, T1 + 1, 38], [-46, T1 + 27, 86], 4.6, 1.8, 11, 0.36, '#c9ccc6'); b.beam([-26, T1 + 12, 34], [-37, T1 + 15, 64], 0.2, '#3a3d3e').cyl(0.5, 0.5, 3, -46.4, T1 + 28.4, 87, '#59646a', 10);
    /* lifeboats, and life rafts in their barrels */ for (const sd of [-1, 1]) for (const z of [-26, -16]) b.add(new T.SphereGeometry(1.7, 14, 10).scale(1, 0.95, 2.6), '#e8702a', sd * 38.8, D + 3.4, z).box(4.4, 0.4, 0.4, sd * 37.6, D + 6.4, z - 2.4, yel).box(4.4, 0.4, 0.4, sd * 37.6, D + 6.4, z + 2.4, yel);
    /* ladders down two of the columns, and the landing for boats */ for (const sd of [-1, 1]) { const x = sd * 35.4; for (const o of [-0.5, 0.5]) b.beam([x, 2, 30 + o], [x, D, 30 + o], 0.14, '#c9ccc6'); for (let y = 2.6; y < D; y += 1.2) b.box(0.1, 0.1, 1, x, y, 30, '#c9ccc6'); b.box(4, 0.4, 6, sd * 36.4, 2.2, 30, grey); }
    G.add(b.mesh()); const sign = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#23282a'; g.font = '700 118px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TRONDELAG BRAVO', w / 2, h / 2 + 6); }); for (const sd of [-1, 1]) { const m = new T.Mesh(new T.PlaneGeometry(38, 4.75), Mat.lit(new T.MeshLambertMaterial({ map: sign, transparent: true, alphaTest: 0.3 }))); m.position.set(sd * 35.95, D + 5, 14); m.rotation.y = sd * Math.PI / 2; const back = new T.Mesh(new T.BoxGeometry(0.2, 5.4, 40), Mat.lit(new T.MeshLambertMaterial({ color: yel }))); back.position.set(sd * 35.8, D + 5, 14); G.add(back, m); }
    const fire = new Builder().surf(S.plain); [[2.1, 9, '#ff8a2a', 0], [1.3, 6.4, '#ffd36a', -1]].forEach(([r, h, c, o]) => fire.add(new T.ConeGeometry(r, h, 9).translate(0, h / 2, 0).rotateX(0.35), c, 0, o * 0.1, o * 0.2)); const f = G.userData.flame = new T.Mesh(fire.geometry(), new T.MeshBasicMaterial({ vertexColors: true })); f.position.set(-46.4, T1 + 29.6, 87); G.add(f); return G;
  }

  function ship({ seed = 1, hull = '#e2571f', name = 'NORDHAVN', funnel = '#e2571f', load = 1, tanker = 0, deck = '#8a4a3a' }) {      // tanker: 1 with pipes on deck instead of containers, 2 with two white gas tanks as well
    const G = new T.Group(), R = rng(seed), b = new Builder(), lights = new Builder(), white = '#f1efe7', grey = '#a4a7a3', dark = '#1d2a30';

    /* hull and main deck */
    b.surf(S.steel);
    for (const [g, c] of [hullBand([-6, 0, 1.6], '#8d2f27'), hullBand([1.6, 2.1], '#f1eee4'), hullBand([2.1, 5, 7.5, 'deck'], hull)]) b.add(g, c);
    const N = 48, dp = [], di = [];
    for (let i = 0; i <= N; i++) { const t = i / N, y = sheer(t) - 0.9, w = hullWidth(t, 10), z = -hullF(t, sheer(t)); dp.push(-w, y, z, w, y, z); if (i < N) { const a = i * 2; di.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.Float32BufferAttribute(dp, 3)); dg.setIndex(di); dg.computeVertexNormals();
    b.add(dg, deck);
    const edge = [[], []];
    for (let i = 1; i <= 22; i++) { const t = i / 26; [-1, 1].forEach((sd, k) => edge[k].push([sd * (hullWidth(t, 10) - 0.2), 9.9, -hullF(t, 10)])); }
    b.surf(S.plain); edge.forEach(e => rail(b, e, '#e9e6dc', 4));
    for (const sd of [-1, 1]) {
      const at = (f, y) => [sd * hullWidth((f + 97 + 0.3 * y) / (190 + 0.7 * y), y), y, -f];
      const [ax, ay, az] = at(82, 7.4); b.box(0.7, 2.6, 1.4, ax, ay, az, '#23292b').box(0.9, 0.7, 2.6, ax, ay - 1.3, az, '#23292b').cyl(0.7, 0.7, 0.9, ax, ay + 1.4, az, '#15191a', 10, 0, Math.PI / 2);
      for (const f of [87, -88]) for (let y = 2.8; y < 6.5; y += 0.9) { const [x, , z] = at(f, y); b.box(0.12, 0.4, 0.7, x, y, z, '#f4f1e6'); }   // draught marks
    }

    /* foredeck and poop: windlasses, winches, bitts, foremast */
    for (const sd of [-1, 1]) {
      windlass(b, sd * 3.9, 14, -85.4, sd);
      b.cyl(0.35, 0.35, 1.2, sd * 7.5, 13, -82, '#2a2c2d', 8).cyl(0.35, 0.35, 1.2, sd * 7.5, 13, -80.5, '#2a2c2d', 8);
      // mooring winch: rope drum between flanges, warping end, gearbox and bed
      const wx = sd * 7, wy = 11.1, wz = 96.6;
      b.surf(S.steel).box(6.4, 0.35, 2.6, wx, 9.5, wz, '#5d6468').cyl(0.62, 0.62, 2.6, wx, wy, wz, '#c9b27c', 18, 0, Math.PI / 2);
      for (let k = 0; k < 9; k++) b.cyl(0.74, 0.74, 0.17, wx - 1.12 + k * 0.28, wy, wz, k % 2 ? '#d8c390' : '#bda468', 18, 0, Math.PI / 2);
      for (const o of [-1.4, 1.4]) b.cyl(1.25, 1.25, 0.16, wx + o, wy, wz, '#3f6b58', 20, 0, Math.PI / 2).box(0.35, 1.7, 1.5, wx + o * 1.2, 10.4, wz, '#3f6b58');
      b.cyl(0.42, 0.62, 0.9, wx + sd * 2.35, wy, wz, '#8f9592', 14, 0, sd * Math.PI / 2).box(1.3, 1.5, 1.9, wx - sd * 2.5, 10.4, wz, '#3f6b58').cyl(0.42, 0.42, 1.3, wx - sd * 2.5, 11.2, wz + 1.1, '#d9a62e', 12, Math.PI / 2).surf(S.plain);
      for (const z of [93.5, 99]) for (const o of [0, 1.3]) b.cyl(0.32, 0.32, 1.1, sd * 11.2 + o * -sd, 9.7, z, '#2a2c2d', 10).cyl(0.42, 0.42, 0.14, sd * 11.2 + o * -sd, 10.3, z, '#2a2c2d', 10);
    }
    foremast(b, 12.3, -90);
    rail(b, [[-5.4, 12.4, -90.5], [-1, 12.4, -96], [1, 12.4, -96], [5.4, 12.4, -90.5]]);

    /* hatches, lashing bridges and stacks */
    const list = [], bays = tanker ? [] : [88, ...Array.from({ length: 9 }, (_, i) => 36 - i * 13.6)];
    bays.forEach((z, bi) => {
      const t = (-z + 106) / 200, hw = Math.min(hullWidth(t, 9), hullWidth(t - 0.06, 9)), cols = Math.min(11, Math.floor((hw * 2 - 0.8) / 2.6)), w = cols * 2.6;
      b.surf(S.steel);
      if (bi < 9) b.box(w, 2, 12.4, 0, 10, z, '#6f7778');
      else { const n = Math.min(hullWidth((-z + 103.4) / 197, 7.5), hw) - 0.9; prism(b, [[-n, z - 6.2], [n, z - 6.2], [w / 2, z - 1], [w / 2, z + 6.2], [-w / 2, z + 6.2], [-w / 2, z - 1]], 9, 2, '#6f7778'); }      // the foremost hatch narrows with the hull
      b.surf(S.plain);
      if (bi) {
        const n = Math.max(1, Math.round(w / 5.2));
        for (let k = 0; k <= n; k++) { const x = -w / 2 + w * k / n; b.box(0.55, 11, 0.55, x, 15.5, z + 6.8, '#83583c').box(0.8, 0.6, 0.8, x, 21.2, z + 6.8, '#e39a2d'); }
        for (const y of [13.6, 17.2]) b.box(w, 0.25, 0.9, 0, y, z + 6.8, '#9a9c97');
        b.box(w, 0.12, 0.12, 0, 18.4, z + 6.4, '#d8d5ca');
      }
      const top = Math.round((bi > 7 ? 4 : bi ? 6 : 4) * load);
      for (let c = 0; c < cols; c++) { const m = Math.max(1, top - Math.floor(R() * 2.4)); for (let k = 0; k < m; k++) list.push([(c - (cols - 1) / 2) * 2.6, 12.4 + k * 2.6, z, 0]); }
    });

    if (tanker) tankDeck(b, tanker);
    /* accommodation: five tall decks, 22 m wide under a 30 m bridge */
    const Y0 = 9.4, F = 4.6, front = 49.5, aft = 62.5;
    const plan = g => [[-9.4 - g, front - g], [9.4 + g, front - g], [11 + g, front + 1.8], [11 + g, aft + g], [-11 - g, aft + g], [-11 - g, front + 1.8]];
    b.surf(S.steel); prism(b, plan(0), Y0, 23.2, white); b.surf(S.plain);
    const win = (x, y, z, side, w = 0.95) => { (R() < 0.55 ? lights : b).box(side ? 0.14 : w, 1.15, side ? w : 0.14, x, y, z, dark); };
    for (let k = 0; k < 5; k++) {
      const y = Y0 + k * F;
      if (k) prism(b, plan(0.18), y - 0.12, 0.22, '#d9d6cb');
      for (const x of [-6.2, -4.7, 4.7, 6.2]) if (k > 1) win(x, y + 2.5, front - 0.04, 0);
      for (const x of [-6, -2, 2, 6]) win(x, y + 2.5, aft + 0.04, 0);
      for (const sd of [-1, 1]) { win(sd * 11.04, y + 2.5, 53, 1); if (k % 2 === 0) win(sd * 11.04, y + 2.5, 54.5, 1); b.box(0.16, 2.2, 1.1, sd * 11.04, y + 1.3, 59.6, '#c9cfc9'); }
    }
    // side galleries, joined across the back, with outside stairs
    for (let k = 1; k <= 4; k++) {
      const y = Y0 + k * F, dir = k % 2 ? 1 : -1;
      b.surf(S.steel).box(30, 0.22, 2.6, 0, y, aft + 1.3, grey);
      for (const sd of [-1, 1]) {
        b.surf(S.steel).box(4, 0.22, 7, sd * 13, y, aft - 3.5, grey).surf(S.plain);
        rail(b, [[sd * 11, y, aft - 7], [sd * 14.9, y, aft - 7], [sd * 14.9, y, aft + 2.5], [k === 3 ? sd * 6.08 : 0, y, aft + 2.5]]); if (k === 3) rail(b, [[sd * 4.72, y, aft + 2.5], [0, y, aft + 2.5]]);      // open where the footbridge lands
        const z0 = aft - 3.2 - dir * 2.9, z1 = aft - 3.2 + dir * 2.9, L = Math.hypot(F, 5.8), a = Math.atan2(F, 5.8) * -dir;
        b.box(1.1, 0.2, L, sd * 12.7, y - F / 2, aft - 3.2, '#8d918d', 0, a);
        for (const x of [12.15, 13.25]) b.beam([sd * x, y - F + 1.1, z0], [sd * x, y + 1.1, z1], 0.1, white);
      }
    }
    for (const sd of [-1, 1]) for (const z of [aft - 7, aft + 2.4]) b.box(0.4, F * 4, 0.4, sd * 14.7, Y0 + F * 2, z, white);

    /* bridge, full beam and no wider */
    b.surf(S.steel).box(30, 0.5, 11.4, 0, 32.7, 52.6, white).box(28.6, 1.2, 8.6, 0, 33.5, 52.9, white).surf(S.plain);
    const bw = 14.35, zf = 48.3, zb = 57.1, glass = new T.Shape([[-zf + 0.1, 0], [-zf + 0.9, 1.55], [-zb, 1.55], [-zb, 0]].map(p => new T.Vector2(...p)));   // windows lean outwards
    b.add(new T.ExtrudeGeometry(glass, { depth: bw * 2, bevelEnabled: false }).rotateY(Math.PI / 2), '#16252c', -bw, 34.1, 0);
    for (let x = -bw; x <= bw + 0.1; x += 2.05) b.beam([x, 34.1, zf - 0.12], [x, 35.65, zf - 0.92], 0.2, white).box(0.2, 1.55, 0.2, x, 34.9, zb, white);
    for (const sd of [-1, 1]) for (let z = zf + 1; z < zb; z += 2) b.box(0.2, 1.55, 0.2, sd * bw, 34.9, z, white);
    b.surf(S.steel).box(29.6, 0.45, 10.6, 0, 35.85, 52.3, white).surf(S.plain).box(29.7, 0.2, 10.7, 0, 35.7, 52.3, funnel);
    rail(b, [[-15, 32.95, 58.2], [-15, 32.95, 47], [15, 32.95, 47], [15, 32.95, 58.2], [-15, 32.95, 58.2]]);
    for (const sd of [-1, 1]) for (const z of [51.5, 56.5]) b.beam([sd * 14.4, 32.5, z], [sd * 10.9, 27.2, z], 0.65, white);

    /* monkey island: radar mast, satcom domes, dish, aerials */
    const Y = 36.05; rail(b, [[-14.5, Y, 57.4], [-14.5, Y, 47.4], [14.5, Y, 47.4], [14.5, Y, 57.4], [-14.5, Y, 57.4]]);
    const leg = y => 1.5 - (y - Y) * 0.09, mz = 54.5, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) {
      const [x, z] = C[i], [x2, z2] = C[(i + 1) % 4]; b.beam([x * 1.5, Y, mz + z * 1.5], [x * 0.55, Y + 10.5, mz + z * 0.55], 0.26, white);
      for (let y = Y; y < Y + 10; y += 2.6) { const p = leg(y), q = leg(y + 2.6); b.beam([x * p, y, mz + z * p], [x2 * q, y + 2.6, mz + z2 * q], 0.13, white).beam([x * q, y + 2.6, mz + z * q], [x2 * q, y + 2.6, mz + z2 * q], 0.13, white); }
    }
    b.box(3, 0.2, 4, 0, Y + 5.3, mz - 1.4, white).box(2.6, 0.2, 2.6, 0, Y + 10.5, mz, white).box(9, 0.22, 0.22, 0, Y + 9, mz, white).cyl(0.1, 0.16, 4, 0.9, Y + 12.5, mz + 0.9, white, 6);
    for (const x of [-4.2, -2.6, 2.6, 4.2]) b.cyl(0.2, 0.2, 0.5, x, Y + 9.4, mz, '#33403f', 8);
    for (const sd of [-1, 1]) { b.cyl(0.16, 0.3, 8.6, sd * 10, Y + 4.3, 55, white, 8).box(3, 0.16, 0.16, sd * 10, Y + 8, 55, white).box(2, 0.16, 0.16, sd * 10, Y + 6.8, 55, white).cyl(0.4, 0.4, 0.7, sd * 10, Y + 8.7, 55, white, 8); b.cyl(0.03, 0.08, 11, sd * 13.6, Y + 5.6, 57, '#e4e2da', 5, 0, sd * -0.07); }
    b.cyl(0.45, 0.6, 1.4, 6.4, Y + 0.7, 55, white, 10).add(new T.SphereGeometry(1.45, 18, 14), '#fbfaf5', 6.4, Y + 2.6, 55).cyl(0.3, 0.4, 1, -4.6, Y + 0.5, 50.5, white, 8).add(new T.SphereGeometry(0.8, 14, 10), '#fbfaf5', -4.6, Y + 1.6, 50.5);
    const dish = new T.SphereGeometry(2.2, 18, 6, 0, Math.PI * 2, 0, 0.75).translate(0, -2.2, 0).rotateX(Math.PI);
    b.cyl(0.25, 0.4, 2, -6.8, Y + 1, 55.4, white, 8).add(dish, '#f7f5ee', -6.8, Y + 2.3, 55.4, 0.75, 0.5).beam([-6.8, Y + 2.3, 55.4], [-6.2, Y + 3.5, 56.4], 0.12, grey);
    for (const x of [-12, 12]) b.cyl(0.5, 0.4, 0.8, x, Y + 1.1, 48.2, '#33403f', 10, Math.PI / 2).cyl(0.12, 0.12, 0.8, x, Y + 0.4, 48.2, white, 6);
    b.box(0.08, 1.2, 1.9, 4.4, Y + 7.8, mz + 1, '#c8332b');
    const radars = G.userData.radars = [[0, Y + 11.2, mz, 5.4], [0, Y + 6.2, mz - 2.4, 4]].map(([x, y, z, w]) => { const r = new Builder(); r.box(w, 0.45, 0.35, 0, 0.35, 0, white).box(w, 0.12, 0.38, 0, 0.35, 0, '#c8332b').cyl(0.4, 0.5, 0.6, 0, -0.2, 0, grey, 10); const m = r.mesh(); m.position.set(x, y, z); G.add(m); return m; });
    radars[0].userData.w = 2.4; radars[1].userData.w = 1.7;

    /* engine casing and funnel */
    b.surf(S.steel).box(13, 13, 10, 0, 15.7, 72.6, white).box(9, 1.6, 8.4, 0, 22.9, 72.6, '#d9d6cb').surf(S.plain);
    for (const sd of [-1, 1]) for (let i = 0; i < 7; i++) b.box(0.2, 0.28, 3.4, sd * 6.55, 15.6 + i * 0.75, 70.6, '#4e5654').box(0.2, 0.28, 3.4, sd * 6.55, 15.6 + i * 0.75, 75, '#4e5654');
    rail(b, [[6.3, 22.2, 67.8], [6.3, 22.2, 77.4], [-6.3, 22.2, 77.4], [-6.3, 22.2, 67.8]]); rail(b, [[-4.7, 22.2, 67.8], [4.7, 22.2, 67.8]]);
    const rad = y => 3.7 - (y - 23) * 0.075, sheerZ = y => 72.6 + (y - 23) * 0.17, long = 1.1;     // stands inside the casing top;                                 // tapered and raked aft
    const stack = (y0, y1, grow, color) => { const g = new T.CylinderGeometry(rad(y1) + grow, rad(y0) + grow, y1 - y0, 28).scale(0.92, 1, long), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + p.getY(i) * 0.17); b.add(g, color, 0, (y0 + y1) / 2, sheerZ((y0 + y1) / 2)); };
    b.surf(S.steel); stack(23, 33.2, 0, funnel); stack(27.4, 29.4, 0.05, white); stack(31.6, 34, 0.07, '#3a3c3e'); b.surf(S.worn).add(new T.CylinderGeometry(3, 3, 0.12, 28).scale(0.92, 1, long), '#6f6a66', 0, 34.03, sheerZ(34)); { const g = new T.TorusGeometry(2.9, 0.09, 6, 36).rotateX(Math.PI / 2).scale(0.92, 1, long); b.add(g, '#4a4c4e', 0, 34.12, sheerZ(34)); } for (const x of [-1.9, 1.9]) b.box(0.8, 0.35, 1.1, x, 34.25, sheerZ(34) + 1.6, '#77716b'); b.surf(S.steel); stack(30.9, 31.15, 0.3, '#d9d6cb'); b.surf(S.plain);
    for (const [x, z, r, h] of [[0, -1.5, 0.95, 3.2], [-1.3, 0.8, 0.5, 2.6], [1.3, 0.8, 0.5, 2.8], [0, 2.3, 0.42, 2.2], [-1.6, -1.4, 0.3, 1.8]]) exhaust(b, x, 34, 74.4 + z * 0.8, r, h - 0.4);
    for (const x of [-0.45, 0.45]) b.beam([x, 23, sheerZ(23) + 4.25], [x, 34, sheerZ(34) + 3.35], 0.12, grey);
    for (let y = 23.8; y < 34; y += 0.8) b.box(0.9, 0.09, 0.09, 0, y, sheerZ(y) + 4.25 - (y - 23) * 0.082, grey);

    /* footbridges from the third gallery to the casing roof, with steps down and a way up to the funnel ladder */
    for (const sd of [-1, 1]) {
      const y = Y0 + 3 * F, x = sd * 5.4, z0 = aft + 2.5, z1 = 68, z2 = 69.1, low = 22.2; b.surf(S.steel).box(1.4, 0.16, z1 - z0 + 0.1, x, y + 0.03, (z0 + z1) / 2, '#8d918d').surf(S.plain);
      for (const o of [-0.68, 0.68]) { rail(b, [[x + o, y + 0.1, z0], [x + o, y + 0.1, z1]], white, 1.3); b.beam([x + o, y - 0.12, z0], [x + o, y - 0.12, z1], 0.24, white).beam([x + o, y - 0.1, z0 + 1.5], [x + o, y - 1.7, z1 - 0.4], 0.14, white).beam([x + o, y + 1.25, z1], [x + o, low + 1.1, z2], 0.1, white).beam([x + o, low, z2], [x + o, low + 1.1, z2], 0.1, white).beam([x + o, y, z1], [x + o, low, z2], 0.14, white); }
      for (let k = 1; k < 4; k++) b.box(1.3, 0.07, 0.32, x, y + 0.05 - k * 0.27, z1 + k * 0.27, '#8d918d');
      b.box(1.1, 2.15, 0.12, sd * 4, y + 1.2, aft + 0.05, '#5f7276').box(0.3, 0.4, 0.14, sd * 4, y + 1.75, aft + 0.06, dark).box(0.1, 0.1, 0.18, sd * 4.38, y + 1.15, aft + 0.08, '#d9a62e');
    }
    for (const o of [-0.3, 0.3]) b.beam([o, 22.2, 76.95], [o, 22.2 + 1.55, 76.95], 0.07, grey); for (let k = 0; k < 4; k++) b.box(0.6, 0.06, 0.06, 0, 22.2 + 0.3 + k * 0.38, 76.95, grey);

    /* lifeboats in davits, stores crane */
    for (const sd of [-1, 1]) lifeboat(b, sd);
    storesCrane(b, 8.5, 9, 66.4);

    G.add(b.mesh()); if (!tanker) G.add(containers(list, seed + 100));
    const gm = Mat.lit(new T.MeshLambertMaterial({ color: '#2a363c', emissive: '#ffcd86', emissiveIntensity: 0 })); glow.mats.push(gm); G.add(new T.Mesh(lights.geometry(), gm));

    const nt = canvasTex(1024, 96, (g, w, h) => { g.fillStyle = '#f6f3ea'; g.font = '700 92px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '26px'; g.fillText(name, w / 2, h / 2 + 5); });
    for (const s of [-1, 1]) {
      const p = new T.Mesh(new T.PlaneGeometry(66, 6.2), Mat.lit(new T.MeshLambertMaterial({ map: nt, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }), S.steel));
      p.position.set(s * 15.08, 6.1, 2); p.rotation.y = s * Math.PI / 2; G.add(p);
    }
    return G;
  }

  /** Flat panels on a leaning wall. `q` is [bottom left, bottom right, top right, top left]; u and v run 0..1 across it. */
  function panel(b, q, u0, u1, v0, v1, out, color) {
    const V = q.map(p => new T.Vector3(...p)), n = V[1].clone().sub(V[0]).cross(V[3].clone().sub(V[0])).normalize().multiplyScalar(out);
    const at = (u, v) => V[0].clone().lerp(V[1], u).lerp(V[3].clone().lerp(V[2], u), v).add(n), P = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap(i => P[i].toArray()), 3)); g.computeVertexNormals(); b.add(g, color);
  }

  /** Harbour tug, 28 m, bow towards -z: raised bow, bulwarks hung with tyres, leaning wheelhouse, long working deck aft. */
  function tug() {
    const b = new Builder(), lights = new Builder(), G = new T.Group(), P = S.paint;
    const cream = '#f6e6b0', blue = '#4f82c4', green = '#66791f', dark = '#5c5a4a', iron = '#3a3a34', orange = '#f0772a', olive = '#4b491f', roof = '#c2bfb2';

    /* hull: one outline [t from stern to bow, half width, side], drawn at several levels */
    const half = [], pw = (v, n) => Math.pow(Math.max(0, v), 2 / n);
    for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; half.push([0.13 * (1 - pw(Math.cos(a), 3.4)), pw(Math.sin(a), 3.4)]); }
    for (let i = 1; i < 10; i++) half.push([0.13 + 0.39 * i / 10, 1]);
    for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI / 2; half.push([0.52 + 0.48 * pw(Math.sin(a), 2.15), pw(Math.cos(a), 2.15)]); }
    const ring = [...half.map(([t, w]) => [t, w, -1]), ...half.slice(0, -1).reverse().map(([t, w]) => [t, w, 1])];
    const line = t => 2.7 + 2 * t ** 2.4, step = t => 0.5 * Math.max(0, Math.min(1, (t - 0.35) / 0.05)), deck = t => line(t) - 1.1;
    const level = (y, W, zs, zf) => ([t, w, sd]) => [sd * w * W * (0.9 + 0.1 * Math.min(1, t / 0.4)), y(t), zs + (zf - zs) * t];
    const strip = (lo, hi, color, from = 0) => {
      const pos = [], idx = [], n = ring.length; ring.forEach(p => pos.push(...lo(p), ...hi(p)));
      for (let i = 0; i < n - 1; i++) if (Math.min(ring[i][0], ring[i + 1][0]) >= from) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); b.add(g, color);
    };
    const keel = level(t => -3.4 + 2.6 * Math.max(0, 1 - t / 0.4) ** 1.3, 1.2, 11.5, -9.5), bilge = level(t => -1.7 + 1.5 * Math.max(0, 1 - t / 0.35), 4.3, 13, -12);
    const wl = level(() => 0.55, 5, 13.6, -13), stripe = level(() => 0.8, 5.03, 13.65, -13.1), band = level(t => line(t) - 0.55, 5.3, 14, -13.95), top = level(t => line(t) + step(t), 5.4, 14.05, -14.15);
    const inTop = level(t => line(t) + step(t), 5.12, 13.75, -13.85), inLow = level(deck, 5.05, 13.7, -13.7), mid = level(deck, 0, 13.7, -13.7);
    b.surf(P); strip(keel, bilge, orange); strip(bilge, wl, orange); strip(wl, stripe, '#f4f1e6'); strip(stripe, band, dark); strip(band, top, dark); strip(inTop, inLow, cream); strip(inLow, mid, green);
    const lip = f => p => { const q = f(p); q[1] += 0.02; q[0] *= 1.006; return q; };
    strip(lip(band), lip(top), blue, 0.36); strip(top, inTop, '#a9bdb8'); strip(lip(top), lip(inTop), '#6d7b92', 0.36);
    // stiffeners inside the bulwark
    b.surf(S.plain); for (const p of ring) { if (p[0] < 0.03 || p[0] > 0.97 || Math.round(p[0] * 100) % 2) continue; b.beam(inLow(p), inTop(p).map((v, i) => i ? v : v * 0.99), 0.1, '#c9b981'); }

    /* tyres on chains, evenly spaced around the hull */
    const pts = ring.map(top), len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
    const along = d => { let i = 1; while (i < len.length - 1 && len[i] < d) i++; const k = (d - len[i - 1]) / (len[i] - len[i - 1]), A = pts[i - 1], B = pts[i], L = len[i] - len[i - 1]; return { p: A.map((v, j) => v + (B[j] - v) * k), n: [(B[2] - A[2]) / L, (A[0] - B[0]) / L] }; };
    const total = len[len.length - 1], COUNT = 21;
    for (let i = 0; i < COUNT; i++) {
      const c = along(total * (i + 0.5) / COUNT); let [nx, nz] = c.n; if (nx * c.p[0] + nz * c.p[2] < 0) { nx = -nx; nz = -nz; }
      const x = c.p[0] + nx * 0.2, y = c.p[1] - 1.75, z = c.p[2] + nz * 0.2, ry = Math.atan2(nx, nz), tilt = (i * 37 % 7 - 3) * 0.02;
      b.surf(S.ground).add(new T.TorusGeometry(0.66, 0.3, 10, 22), '#2b2b2a', x, y, z, 0, ry, 0).surf(S.plain).add(new T.TorusGeometry(0.62, 0.05, 6, 22), '#5a5a57', x + nx * 0.3, y, z + nz * 0.3, 0, ry, 0).add(new T.TorusGeometry(0.42, 0.06, 6, 18), '#474745', x + nx * 0.22, y, z + nz * 0.22, 0, ry, 0);
      for (const o of [-1, 1]) { const e = along(Math.max(0.1, Math.min(total - 0.1, total * (i + 0.5) / COUNT + o * 0.8))).p; b.beam([x + nx * 0.1 + (o * nz) * 0.35, y + 0.75, z + nz * 0.1 - (o * nx) * 0.35 + tilt], [e[0] + nx * 0.06, e[1], e[2] + nz * 0.06], 0.07, '#1f1f1d'); }
    }

    /* deckhouse */
    const H0 = 1.5, H1 = 5.4, house = [[-3.4, 2.6], [-3.4, -6], [-2.1, -7.5], [2.1, -7.5], [3.4, -6], [3.4, 2.6]], grow = (pl, g) => pl.map(([x, z]) => [x + Math.sign(x) * g, z + (z < -1 ? -g : g)]);
    const wall = (lo, y0, hi, y1, i) => { const j = (i + 1) % lo.length; return [[lo[j][0], y0, lo[j][1]], [lo[i][0], y0, lo[i][1]], [hi[i][0], y1, hi[i][1]], [hi[j][0], y1, hi[j][1]]]; };
    const window_ = (q, u0, u1, v0, v1, frame, fu, fv) => { panel(b, q, u0 - fu, u1 + fu, v0 - fv, v1 + fv, 0.04, frame); panel(lights, q, u0, u1, v0, v1, 0.08, '#fff'); };
    b.surf(P); prism(b, house, H0, H1 - H0, cream); prism(b, grow(house, 0.5), H1, 0.32, blue); prism(b, grow(house, 0.42), H1 + 0.3, 0.05, green); b.surf(S.plain);
    const side = [[3.4, H0, 2.6], [3.4, H0, -6], [3.4, H1, -6], [3.4, H1, 2.6]], port = [[-3.4, H0, -6], [-3.4, H0, 2.6], [-3.4, H1, 2.6], [-3.4, H1, -6]];
    for (const [q, f] of [[side, u => u], [port, u => 1 - u]]) {
      for (const c of [0.42, 0.6, 0.78]) window_(q, f(c) - 0.055, f(c) + 0.055, 0.62, 0.88, '#c9961a', 0.012, 0.03);
      panel(b, q, f(0.13) - 0.055, f(0.13) + 0.055, 0.18, 0.965, 0.05, '#8a7430'); panel(b, q, f(0.13) - 0.047, f(0.13) + 0.047, 0.2, 0.945, 0.08, '#d9c98f');
    }
    for (const i of [1, 3]) window_(wall(house, H0, house, H1, i), 0.3, 0.7, 0.58, 0.84, '#c9961a', 0.04, 0.03);
    window_(wall(house, H0, house, H1, 2), 0.12, 0.3, 0.6, 0.84, '#c9961a', 0.02, 0.03); window_(wall(house, H0, house, H1, 2), 0.7, 0.88, 0.6, 0.84, '#c9961a', 0.02, 0.03);
    // name, lifebuoys, ladders
    const nt = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#d3161c'; g.font = '700 104px "Barlow", "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Tugboat', w / 2, h / 2 + 4); });
    for (const s of [-1, 1]) { const m = new T.Mesh(new T.PlaneGeometry(3.6, 0.9), Mat.lit(new T.MeshLambertMaterial({ map: nt, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }), P)); m.position.set(s * 4, H1 + 1.02, -2.6); m.rotation.y = s * Math.PI / 2; G.add(m); }
    for (const s of [-1, 1]) b.surf(P).box(0.08, 0.96, 3.9, s * 3.93, H1 + 1.02, -2.6, '#f4efdc').surf(S.plain);      // name boards on the rail
    const ringBuoy = (x, y, z, ry) => { for (let k = 0; k < 8; k++) b.add(new T.TorusGeometry(0.42, 0.13, 8, 5, Math.PI / 4).rotateZ(k * Math.PI / 4), k % 2 ? '#f6f3ea' : '#d8261f', x, y, z, 0, ry, 0); };
    for (const s of [-1, 1]) { ringBuoy(s * 3.55, 4.75, -5.35, Math.PI / 2); ringBuoy(s * 3.9, H1 + 1, 1.2, Math.PI / 2); }
    const ladder = (x0, y0, z0, x1, y1, z1, wx, wz, n, c, t = 0.13) => { for (const s of [-1, 1]) b.beam([x0 + s * wx, y0, z0 + s * wz], [x1 + s * wx, y1, z1 + s * wz], t, c); for (let k = 1; k < n; k++) { const q = k / n, x = x0 + (x1 - x0) * q, y = y0 + (y1 - y0) * q, z = z0 + (z1 - z0) * q; b.beam([x - wx, y, z - wz], [x + wx, y, z + wz], t * 0.8, c); } };
    ladder(0, 2.9, -10, 0, H1 + 0.3, -7.9, 0.5, 0, 8, '#26261f', 0.17); for (const s of [-1, 1]) { ladder(s * 2.3, 1.7, 2.85, s * 2.3, H1 + 1.4, 2.85, 0.35, 0, 11, '#26261f', 0.1); b.beam([s * 0.6, 3.9, -10.1], [s * 0.6, H1 + 1.4, -7.9], 0.09, olive); }
    const R = grow(house, 0.38), ry = H1 + 0.32; for (const s of [0, 1]) { const v = i => { const [x, z] = R[i]; return [s ? -x : x, ry, z]; }; rail(b, [v(0), v(1), v(2), [s ? 0.6 : -0.6, ry, -7.88]], olive, 1.5); } rail(b, [[-1.9, ry, 2.98], [1.9, ry, 2.98]], olive, 1.5);

    /* wheelhouse: faceted front, leaning outwards, with a bevelled roof */
    const lo = [[-2.05, -0.5], [-2.05, -3.9], [-1.05, -5.4], [1.05, -5.4], [2.05, -3.9], [2.05, -0.5]], hi = grow(lo, 0.38), cap = grow(lo, -0.35), W0 = H1 + 0.33, W1 = 8.85, W2 = 9.35;
    const shell = (A, y0, B, y1, color) => { for (let i = 0; i < A.length; i++) panel(b, wall(A, y0, B, y1, i), 0, 1, 0, 1, 0, color); };
    b.surf(P); shell(lo, W0, hi, W1, cream); shell(grow(hi, 0.12), W1, cap, W2, roof); prism(b, cap, W2 - 0.03, 0.05, roof); prism(b, grow(hi, 0.14), W1 - 0.05, 0.1, iron); b.surf(S.plain);
    for (const i of [1, 2, 3]) { const q = wall(lo, W0, hi, W1, i), u = wall(grow(hi, 0.12), W1, cap, W2, i); for (const c of i === 2 ? [0.27, 0.73] : [0.5]) { const w = i === 2 ? 0.18 : 0.36; window_(q, c - w, c + w, 0.5, 0.9, iron, 0.03, 0.02); window_(u, c - w * 0.75, c + w * 0.75, 0.25, 0.75, iron, 0.02, 0.08); } }
    for (const i of [0, 4]) {
      const q = wall(lo, W0, hi, W1, i), u = wall(grow(hi, 0.12), W1, cap, W2, i), f = c => i ? c : 1 - c;
      for (const c of [0.2, 0.8]) window_(q, f(c) - 0.13, f(c) + 0.13, 0.45, 0.9, iron, 0.015, 0.02);
      panel(b, q, 0.38, 0.62, 0.02, 0.93, 0.05, '#5a2408'); panel(b, q, 0.4, 0.6, 0.04, 0.91, 0.07, '#8a3d12'); window_(q, 0.43, 0.57, 0.52, 0.85, '#401a06', 0.01, 0.015);
      for (const c of [0.2, 0.5, 0.8]) window_(u, c - 0.09, c + 0.09, 0.25, 0.75, iron, 0.012, 0.08);
    }
    { const q = wall(lo, W0, hi, W1, 2), c = q[0].map((v, k) => (v + q[1][k]) / 2 * 0.3 + (q[2][k] + q[3][k]) / 2 * 0.7); b.cyl(0.26, 0.26, 0.06, 0.48, c[1], c[2] - 0.1, '#f4f1e6', 16, Math.PI / 2).cyl(0.08, 0.08, 0.1, 0.48, c[1], c[2] - 0.12, '#222', 8, Math.PI / 2); }   // clear view screen

    /* funnel, exhausts */
    const fun = (y0, y1, color, g = 0) => { const at = y => { const k = (y - W0) / 4.6; return [[-1.25 + 0.12 * k - g, -0.35 + 0.55 * k - g], [1.25 - 0.12 * k + g, -0.35 + 0.55 * k - g], [1.25 - 0.12 * k + g, 2 + g], [-1.25 + 0.12 * k - g, 2 + g]]; }; shell(at(y0), y0, at(y1), y1, color); return at(y1); };
    b.surf(P); fun(W0, 7.8, orange); fun(7.8, 8.5, blue); const ft = fun(8.5, 9.1, '#5f6c80'); prism(b, ft, 9.08, 0.05, '#2a2b2c'); b.surf(S.plain);
    for (const s of [-1, 1]) { b.cyl(0.24, 0.24, 0.6, s * 0.5, 9.35, 1.3, '#5a4336', 12); b.beam([s * 0.5, 9.55, 1.3], [s * 0.5, 9.95, 1.9], 0.42, '#5a4336').cyl(0.1, 0.1, 3.5, s * 1.45, H1 + 2.05, 2.05, iron, 8); for (let k = 0; k < 5; k++) b.box(0.06, 0.09, 1, s * (1.24 - k * 0.006), H1 + 0.95 + k * 0.24, 1.2, '#8f4419'); }

    /* a stub of a mast on the wheelhouse with one crosstree, a light on top, and the flag on a staff at the stern */
    const MT = W2 + 2.2; b.surf(P).beam([0, W2, -1.2], [0, MT, -0.95], 0.26, '#33342c').beam([0, W2, -0.55], [0, W2 + 1.3, -1.02], 0.14, '#33342c').surf(S.plain).box(2.4, 0.08, 0.08, 0, W2 + 1.55, -1.02, '#26261f').box(0.6, 0.08, 0.4, 0, MT, -0.95, '#26261f').cyl(0.14, 0.14, 0.36, 0, MT + 0.22, -0.95, '#d8261f', 10);
    for (const s of [-1, 1]) b.box(0.14, 0.26, 0.14, s * 1.1, W2 + 1.7, -1.02, '#26261f');
    { const y = line(0.02), z = 13.3; b.beam([0, y - 0.6, z], [0, y + 2.9, z + 0.5], 0.09, '#d8d2bd'); for (let k = 0; k < 4; k++) b.box(0.05, 0.85, 0.42, Math.sin(k * 1.4) * 0.1, y + 2.35 - k * 0.06, z + 0.66 + k * 0.38, k % 2 ? '#d85a14' : '#c44c0e', Math.cos(k * 1.4) * 0.35); }
    b.cyl(0.07, 0.1, 0.45, -1, W2 + 0.2, -4.2, '#f4f1e6', 8).cyl(0.32, 0.32, 0.85, -1, W2 + 0.65, -4.2, '#f7f5ee', 16, Math.PI / 2).cyl(0.27, 0.27, 0.04, -1, W2 + 0.65, -4.64, '#cfe0e4', 16, Math.PI / 2);   // searchlight
    b.cyl(0.05, 0.05, 0.4, 0.7, W2 + 0.2, -3.6, iron, 6).cyl(0.13, 0.26, 0.9, 0.7, W2 + 0.45, -3.6, '#8f9592', 12, Math.PI / 2).cyl(0.03, 0.05, 1.7, 1.3, W2 + 0.85, -2.2, iron, 6).cyl(0.16, 0.24, 0.3, 1.3, W2 + 0.15, -2.2, iron, 8);   // horn, aerial
    b.box(0.6, 0.35, 0.5, -1.2, W2 + 0.2, -1.6, '#1d1d1b').box(0.35, 0.22, 0.06, -1.2, W2 + 0.2, -1.88, '#d8261f').cyl(0.14, 0.2, 0.5, 0, W2 + 0.25, -2.6, '#e4e2da', 10).box(2.2, 0.16, 0.24, 0, W2 + 0.6, -2.6, '#f4f1e6');       // signal lamp, radar
    { const c = new T.TorusGeometry(0.42, 0.2, 10, 14, Math.PI); b.add(c, '#4b4b40', -0.9, W2 + 0.75, -0.95, 0, 0.5, 0).cyl(0.2, 0.2, 0.75, -0.53, W2 + 0.4, -1.15, '#4b4b40', 12).cyl(0.2, 0.2, 0.25, -1.27, W2 + 0.65, -0.75, '#4b4b40', 12); }   // ventilator

    /* deck gear */
    const dy = z => deck((14 - z) / 28), bitt = (x, z, h, turn = 0) => { const y = dy(z), dx = turn ? 0 : 0.42, dz = turn ? 0.42 : 0; for (const s of [-1, 1]) b.cyl(0.22, 0.22, h, x + s * dx, y + h / 2, z + s * dz, iron, 12).cyl(0.27, 0.27, 0.1, x + s * dx, y + h, z + s * dz, '#4d4d45', 12); b.beam([x - dx * 2, y + h * 0.66, z - dz * 2], [x + dx * 2, y + h * 0.66, z + dz * 2], 0.15, '#4d4d45'); };
    b.surf(P); bitt(0, -12, 1.9); bitt(-2.9, -9.2, 1.5, 1); bitt(2.9, -9.2, 1.5, 1); for (const s of [-1, 1]) { bitt(s * 4.4, -3.4, 1.5, 1); bitt(s * 4.2, 4.6, 1.5, 1); }
    { const y = dy(-10.6); b.cyl(0.55, 0.7, 0.3, 1.5, y + 0.15, -10.6, iron, 18).cyl(0.42, 0.5, 0.85, 1.5, y + 0.7, -10.6, '#4d4d45', 18).cyl(0.68, 0.6, 0.18, 1.5, y + 1.2, -10.6, '#8a7430', 18).cyl(0.16, 0.16, 0.12, 1.5, y + 1.34, -10.6, '#6a5820', 10); }   // capstan
    { const y = dy(4); b.box(2.6, 0.25, 1.8, 0, y + 0.12, 4.1, iron); for (const s of [-1, 1]) b.cyl(0.85, 0.85, 0.14, s * 0.85, y + 1, 4.1, '#4d4d45', 20, 0, Math.PI / 2).box(0.2, 1.1, 1, s * 1.05, y + 0.6, 4.1, iron); b.cyl(0.6, 0.6, 1.6, 0, y + 1, 4.1, '#a98650', 18, 0, Math.PI / 2); for (let k = 0; k < 7; k++) b.cyl(0.68, 0.68, 0.1, -0.68 + k * 0.227, y + 1, 4.1, '#c39c60', 18, 0, Math.PI / 2); b.surf(S.plain).beam([0, y + 1, 4.7], [0, dy(6.4) + 0.75, 6.4], 0.34, iron).add(new T.TorusGeometry(0.36, 0.11, 8, 16, 4.6), iron, 0, dy(6.6) + 0.75, 6.75, Math.PI / 2, 0, 0.9); }   // winch and tow hook
    for (let k = 0; k < 6; k++) b.add(new T.TorusGeometry(1.15 - k % 3 * 0.17, 0.085, 6, 26), k % 2 ? '#b98f55' : '#8f6a39', 1.9 + Math.sin(k * 2) * 0.05, dy(7.2) + 0.1 + (k / 3 | 0) * 0.14, 7.2 + Math.cos(k * 3) * 0.05, Math.PI / 2);   // hawser
    b.surf(P).box(1.5, 0.22, 1.5, -1.8, dy(9) + 0.1, 9, '#9fb58f').box(1.3, 0.06, 1.3, -1.8, dy(9) + 0.23, 9, '#aec39d').surf(S.plain);
    const hoop = (x, z, r, h, turn) => { const y = dy(z), g = new T.TorusGeometry(r, 0.14, 8, 16, Math.PI); b.add(g, iron, x, y + h, z, 0, turn, 0); for (const s of [-1, 1]) b.cyl(0.14, 0.14, h, x + s * r * Math.cos(turn), y + h / 2, z - s * r * Math.sin(turn), iron, 8); };
    hoop(0, 12.6, 0.5, 0.9, 0); for (const s of [-1, 1]) b.beam([s * 4.6, dy(10.5), 10.5], [s * 4, dy(10.5) + 1.3, 10.5], 0.24, iron); b.beam([-4, dy(10.5) + 1.3, 10.5], [4, dy(10.5) + 1.3, 10.5], 0.24, iron);   // stern pins, tow bow
    for (const s of [-1, 1]) for (const z of [8, 11.6]) b.box(0.5, 0.25, 0.7, s * 4.72, line((14 - z) / 28) + 0.1, z, '#c0392b');   // fairleads

    /* under water: shaft, propeller in its nozzle, rudder */
    b.surf(P).cyl(0.2, 0.2, 4, 0, -2, 9.4, orange, 10, Math.PI / 2).add(new T.CylinderGeometry(1.35, 1.2, 1.5, 24, 1, true), orange, 0, -2, 11.6, Math.PI / 2).box(0.25, 2.6, 1.5, 0, -1.9, 13.3, orange).surf(S.plain);
    for (let k = 0; k < 4; k++) b.box(0.5, 1.05, 0.1, Math.sin(k * 1.571) * 0.6, -2 + Math.cos(k * 1.571) * 0.6, 11.6, '#c9cfc9', 0.5, 0, -k * 1.571);

    G.add(b.mesh()); const gm = Mat.lit(new T.MeshLambertMaterial({ color: '#33424a', emissive: '#ffcd86', emissiveIntensity: 0, side: T.DoubleSide })); glow.mats.push(gm); G.add(new T.Mesh(lights.geometry(), gm));
    return G;
  }

  /** Breakwater light: masonry tower with painted bands, gallery and glazed lantern. The lamp is at y = 29.2. */
  function lighthouse(b, x, z, c, face = 0, base = true) {
    const r = y => 4.15 - (y - 5.9) * 0.066, stone = '#b9b4a6', white = '#f3efe3', dk = '#24363e', cs = Math.cos, sn = Math.sin;
    const at = (a, d, y) => [x + sn(a) * d, y, z + cs(a) * d], on = (a, y, w, h, d, out, color) => { const p = at(a, r(y) + out, y); b.box(w, h, d, ...p, color, a); };
    b.surf(S.concrete); if (base) b.cyl(9.2, 10, 5, x, 3.4, z, stone, 28);
    b.cyl(5.6, 5.9, 0.5, x, 6.1, z, '#a49f91', 28).cyl(4.9, 5.1, 0.5, x, 6.5, z, '#b4af9f', 28);
    b.surf(S.plaster); for (const [y0, y1, k] of [[6.6, 10.4, 1], [10.4, 14.6, 0], [14.6, 19, 1], [19, 23.4, 0], [23.4, 26.4, 1]]) b.cyl(r(y1), r(y0), y1 - y0, x, (y0 + y1) / 2, z, k ? c : white, 32);
    b.surf(S.concrete).cyl(r(7) + 0.35, r(7) + 0.5, 0.9, x, 7, z, stone, 32).surf(S.plain); for (const y of [10.4, 19]) b.cyl(r(y) + 0.12, r(y) + 0.12, 0.24, x, y, z, '#d8d2c0', 32);
    on(face, 8.6, 2, 3.4, 0.5, -0.05, '#d8d2c0'); on(face, 8.5, 1.4, 2.9, 0.5, 0.06, '#3c2f25'); on(face, 8.5, 0.08, 2.9, 0.5, 0.08, '#1f1813'); on(face, 10.5, 2.4, 0.3, 0.9, 0.1, '#d8d2c0');
    for (let k = 0; k < 6; k++) { const a = face + 1.1 + k * 1.75, y = 11.8 + k * 2.3; on(a, y, 1.25, 1.9, 0.4, -0.05, '#d8d2c0'); on(a, y, 0.8, 1.45, 0.4, 0.03, dk); on(a, y, 0.08, 1.45, 0.4, 0.06, '#e9e4d6'); on(a, y - 1.05, 1.5, 0.2, 0.6, 0.05, '#c3bdac'); }
    // gallery on brackets, railing, lantern room with glazing bars, domed roof
    for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; b.beam(at(a, r(25) - 0.1, 24.9), at(a, 4.1, 26.4), 0.28, '#d8d2c0'); }
    b.surf(S.paint).cyl(4.4, 4.2, 0.4, x, 26.6, z, '#9aa09b', 32).cyl(2.4, 2.5, 1, x, 27.3, z, c, 24).surf(S.plain).cyl(1.9, 1.9, 2.8, x, 29.1, z, dk, 20).cyl(0.8, 0.8, 1.6, x, 29.2, z, '#e9f2ee', 12);
    rail(b, Array.from({ length: 17 }, (_, k) => at(k / 16 * 6.283, 4.2, 26.8)), '#ece8dc', 1.7);
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, a2 = (k + 1) / 12 * 6.283; b.beam(at(a, 2.2, 27.7), at(a, 2.2, 30.6), 0.14, '#ece8dc'); for (const y of [28.7, 29.7]) b.beam(at(a, 2.2, y), at(a2, 2.2, y), 0.08, '#ece8dc'); }
    b.surf(S.paint).cyl(2.75, 2.75, 0.3, x, 30.7, z, '#ece8dc', 24).add(new T.SphereGeometry(2.5, 24, 8, 0, 6.2832, 0, 1.571).scale(1, 0.8, 1), c, x, 30.8, z).surf(S.plain).add(new T.SphereGeometry(0.4, 12, 8), '#d9a62e', x, 33, z).cyl(0.04, 0.07, 2.6, x, 34.4, z, '#3b3f40', 6).box(1.5, 0.35, 0.06, x + 0.3, 34.4, z, '#3b3f40', 0.6);
    if (!base) return;
    for (const o of [-0.35, 0.35]) b.beam([x + o, 0.5, z + 10.05], [x + o, 6.6, z + 9.25], 0.14, '#d9a62e'); for (let y = 1; y < 6; y += 0.6) b.box(0.8, 0.09, 0.09, x, y, z + 10 - (y - 0.5) * 0.13, '#d9a62e');
    for (let k = 0; k < 8; k++) { const a = 0.4 + k / 8 * 6.283; b.surf(S.paint).cyl(0.28, 0.34, 0.9, ...at(a, 8.3, 6.3), '#3a3a34', 10).surf(S.plain); }
  }

  /** Channel buoy. Red (port) carries a can on top, green (starboard) a cone. The lamp is at y = 7.3. */
  function buoy(red, no) {
    const b = new Builder(), G = new T.Group(), c = red ? '#d3352a' : '#1c9a5a', dk = red ? '#a5241c' : '#137244', P = S.worn;
    b.surf(P).cyl(2.7, 2.7, 1.1, 0, 0.75, 0, c, 28).cyl(2.2, 2.7, 0.35, 0, 1.47, 0, c, 28).cyl(2.7, 2.2, 1.1, 0, -0.75, 0, '#4a4a35', 28).cyl(2.74, 2.72, 0.35, 0, 0.16, 0, '#565c33', 28);   // float, weed at the waterline
    b.surf(S.ground).add(new T.TorusGeometry(2.72, 0.17, 8, 30), '#262625', 0, 1.1, 0, Math.PI / 2).surf(P);
    const L = [[-1, -1], [1, -1], [1, 1], [-1, 1]], w = y => 1.35 - (y - 1.6) * 0.15;
    L.forEach(([x, z], i) => { const [x2, z2] = L[(i + 1) % 4], p = (a, d, y) => [a * w(y), y, d * w(y)]; b.beam(p(x, z, 1.5), p(x, z, 6.4), 0.2, c); for (const [y, h] of [[1.7, 1.2], [4.9, 1.4]]) b.beam(p(x, z, y), p(x2, z2, y + h), 0.1, dk).beam(p(x2, z2, y), p(x, z, y + h), 0.1, dk); b.beam(p(x, z, 2.95), p(x2, z2, 2.95), 0.13, c).beam(p(x, z, 4.85), p(x2, z2, 4.85), 0.13, c); });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, y = 3.9, d = w(y) + 0.06; b.box(2.05, 1.75, 0.08, Math.sin(a) * d, y, Math.cos(a) * d, c, a); }                      // daymark plates
    for (const s of [-1, 1]) b.surf(S.plain).add(new T.TorusGeometry(0.28, 0.07, 6, 14), '#3a3a34', s * 2, 1.85, 0).surf(P);
    b.cyl(1.15, 1.05, 0.16, 0, 6.45, 0, '#8f9592', 20).surf(S.plain); rail(b, Array.from({ length: 9 }, (_, k) => [Math.sin(k * 0.7854) * 1.05, 6.5, Math.cos(k * 0.7854) * 1.05]), dk, 2);
    for (const s of [-1, 1]) b.box(0.9, 0.07, 0.75, 0, 6.2, s * 1.25, '#17324d', 0, s * 0.7);                                                                                    // solar panels
    b.cyl(0.3, 0.36, 0.4, 0, 6.75, 0, '#3a3a34', 12).cyl(0.26, 0.26, 0.6, 0, 7.25, 0, red ? '#ff6a58' : '#6dffb4', 14).cyl(0.34, 0.34, 0.12, 0, 7.6, 0, '#3a3a34', 12).cyl(0.07, 0.07, 1.2, 0, 8.1, 0, '#3a3a34', 8).surf(P);
    if (red) b.cyl(0.75, 0.75, 1.5, 0, 9.3, 0, c, 20); else b.cyl(0.03, 0.95, 1.7, 0, 9.4, 0, c, 20);
    const nt = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#f6f3ea'; g.font = '700 118px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(no, w / 2, h / 2 + 6); });
    const nm = Mat.lit(new T.MeshLambertMaterial({ map: nt, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }), P); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, d = w(3.9) + 0.12, m = new T.Mesh(new T.PlaneGeometry(1.5, 1.5), nm); m.position.set(Math.sin(a) * d, 3.9, Math.cos(a) * d); m.rotation.y = a; G.add(m); }
    G.add(b.mesh()); return G;
  }

  /** River barge, 104 m, low in the water, wheelhouse aft. */
  function barge() {
    const b = new Builder().surf(S.steel), s = new T.Shape(); s.moveTo(-5.2, -52); s.lineTo(5.2, -52); s.lineTo(5.7, -46); s.lineTo(5.7, 44); s.quadraticCurveTo(4.6, 51, 0, 52); s.quadraticCurveTo(-4.6, 51, -5.7, 44); s.lineTo(-5.7, -46); s.closePath();
    b.add(new T.ExtrudeGeometry(s, { depth: 3.2, bevelEnabled: false }).rotateX(-Math.PI / 2), '#22333c', 0, -0.8, 0).add(new T.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: false }).rotateX(-Math.PI / 2), '#c9c4b4', 0, 2.4, 0);
    b.box(9.6, 1.8, 72, 0, 3.4, -5, '#7a4a38'); b.surf(S.ground); for (let i = 0; i < 6; i++) b.add(new T.ConeGeometry(5.4, 2.6, 9).scale(0.85, 1, 1.25), '#2b2a29', 0, 5, -34 + i * 11.6); b.surf(S.steel);
    b.box(9, 2.8, 11, 0, 4, 42, '#f3f1ea').box(6, 2.6, 5, 0, 6.6, 39.5, '#f3f1ea').surf(S.plain).box(6.1, 1.2, 5.1, 0, 7, 39.5, '#1d2b31').box(6.6, 0.3, 5.6, 0, 8, 39.5, '#c8332b').cyl(0.1, 0.12, 5, 0, 10, 39.5, '#e4e2da', 6).cyl(0.1, 0.12, 5, 0, 5, -48, '#e4e2da', 6).box(3.6, 1.4, 1.7, 2.4, 3.6, 49.4, '#2c6f94').box(1.4, 0.9, 2, 0, 3.2, -46, '#5d6468');
    return b.mesh();
  }

  function ferry(river) {
    if (river) {                                              // harbour ferry, line 62: low, blunt, open top deck
      const b = new Builder().surf(S.paint), s = new T.Shape(); s.moveTo(-5.6, -20); s.lineTo(5.6, -20); s.lineTo(6.3, -14); s.lineTo(6.3, 13); s.quadraticCurveTo(5, 20, 0, 21); s.quadraticCurveTo(-5, 20, -6.3, 13); s.lineTo(-6.3, -14); s.closePath();
      const lay = (y, h, k, c) => { b.add(new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).scale(k, k, 1).rotateX(-Math.PI / 2), c, 0, y, 0); };
      lay(-1, 1.6, 0.97, '#a8322a'); lay(0.6, 1.5, 1, '#1d2a33'); lay(2.1, 0.7, 1.015, '#f2b91e'); lay(2.8, 0.25, 1, '#c9c4b4');
      b.box(10.6, 2.9, 27, 0, 4.4, 1, '#f7f5ee').box(10.8, 1.3, 25, 0, 4.8, 1, '#22343c').box(11.4, 0.3, 30, 0, 6, 1, '#f7f5ee').box(6.6, 2.5, 5, 0, 7.4, -8, '#f7f5ee').box(6.8, 1.2, 5.2, 0, 7.8, -8, '#22343c').box(7.2, 0.3, 5.8, 0, 8.8, -8, '#f2b91e').surf(S.plain);
      rail(b, [[-5.4, 6.1, -5], [-5.4, 6.1, 15.5], [5.4, 6.1, 15.5], [5.4, 6.1, -5]], '#e9e6dc', 2); for (let z = -2; z < 14; z += 2.4) for (const x of [-2.6, 2.6]) b.box(3.4, 0.5, 0.9, x, 6.5, z, '#c8332b'); b.cyl(0.1, 0.14, 5, 0, 11.3, -7, '#e4e2da', 6).box(1.2, 1.6, 0.05, 0, 9, 16, '#c8332b').box(0.08, 3, 0.08, 0, 7.6, 16, '#e4e2da');
      return b.mesh();
    }
    const b = new Builder().surf(Mat.SURF.steel), s = new T.Shape();
    s.moveTo(-6, -18); s.quadraticCurveTo(0, -23, 6, -18); s.lineTo(6, 18); s.quadraticCurveTo(0, 23, -6, 18); s.closePath();
    const h = new T.ExtrudeGeometry(s, { depth: 4.5, bevelEnabled: false }); h.rotateX(-Math.PI / 2); b.add(h, '#1c5f86', 0, -1, 0);
    b.box(11, 3, 32, 0, 5, 0, '#fbf9f2').box(11.2, 1.1, 30, 0, 5.3, 0, '#24363e').box(9, 2.8, 22, 0, 7.9, 0, '#fbf9f2').box(9.2, 1.1, 20, 0, 8.1, 0, '#24363e');
    b.box(6, 2.4, 5, 0, 10.4, 0, '#fbf9f2').box(6.2, 1.1, 5.2, 0, 10.7, 0, '#24363e').cyl(1.2, 1.4, 4, 0, 11, 7, '#d8412f', 12);
    return b.mesh();
  }

  /** Fast passenger catamaran, 40 m. */
  function catamaran() {
    const b = new Builder().surf(S.paint), s = new T.Shape(); s.moveTo(-1.5, -20); s.lineTo(1.5, -20); s.lineTo(1.5, 8); s.quadraticCurveTo(1.2, 16, 0, 20); s.quadraticCurveTo(-1.2, 16, -1.5, 8); s.closePath();
    for (const x of [-4.2, 4.2]) b.add(new T.ExtrudeGeometry(s, { depth: 3.6, bevelEnabled: false }).rotateX(-Math.PI / 2), '#f3f4f2', x, -1, 0).add(new T.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false }).rotateX(-Math.PI / 2), '#1f4f8c', x, 1.7, 0);
    b.box(11.2, 0.9, 32, 0, 2.7, 3, '#f3f4f2').box(10.6, 2.7, 26, 0, 4.4, 2.6, '#f7f7f4').box(10.8, 1.2, 24, 0, 4.8, 2.2, '#1f2e37').box(10, 2, 3, 0, 4, -11, '#f7f7f4', 0, 0.35).box(10.8, 0.25, 28, 0, 5.85, 3, '#1f4f8c').box(9.4, 2.3, 15, 0, 7, 5, '#f7f7f4').box(9.6, 1.1, 13.4, 0, 7.2, 5, '#1f2e37');
    b.box(5.4, 2.1, 4.6, 0, 8.6, -4, '#f7f7f4').box(5.6, 1, 4.8, 0, 9, -4, '#1f2e37').surf(S.plain).cyl(0.1, 0.16, 5, 0, 11.6, 0, '#e4e2da', 6).box(2.6, 0.2, 0.3, 0, 12.4, 0, '#e4e2da'); rail(b, [[-5, 2.9, 14], [-5, 2.9, 18.4], [5, 2.9, 18.4], [5, 2.9, 14]], '#e9e6dc', 2);
    return b.mesh();
  }

  /** The Munkholmen boat, 22 m, from photographs: a long, low white hull with a blue line, big windows all along, the wheelhouse forward, an open deck aft. Bow towards -z. */
  function launch() {
    const b = new Builder().surf(S.paint), hull = (k, y, h, c) => { const s = new T.Shape(); s.moveTo(-2.6 * k, -10.6 * k); s.lineTo(2.6 * k, -10.6 * k); s.lineTo(2.95 * k, -8); s.lineTo(2.95 * k, 3); s.quadraticCurveTo(2.5 * k, 8.2, 0, 11 * k); s.quadraticCurveTo(-2.5 * k, 8.2, -2.95 * k, 3); s.lineTo(-2.95 * k, -8); s.closePath(); b.add(new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), c, 0, y, 0); };
    hull(0.93, -1, 1.15, '#6d2723'); hull(0.96, 0.15, 0.1, '#23282c'); hull(0.97, 0.25, 1.05, '#f3f3ef'); hull(1, 1.3, 0.24, '#2358a6'); hull(0.985, 1.54, 0.2, '#f3f3ef'); hull(0.93, 1.74, 0.04, '#8b8f8c');
    b.box(3.6, 0.06, 3, 0, 1.8, -6.7, '#3f7a56').box(0.7, 0.35, 0.7, 0, 1.95, -8.3, '#3f7a56');                                             // the green foredeck
    /* the saloon: windows from end to end, a white roof with rafts and lifebuoys on it */
    const wall = (z0, z1, w, y0, y1) => b.surf(S.paint).box(w, y1 - y0, z1 - z0, 0, (y0 + y1) / 2, (z0 + z1) / 2, '#f6f6f2'); wall(-2.4, 6.6, 4.9, 1.78, 3.5); b.surf(S.plain).box(4.96, 0.82, 8.7, 0, 2.86, 2.1, '#1f2d34'); for (let z = -2.2; z < 6.8; z += 1.24) b.box(5, 0.86, 0.2, 0, 2.86, z, '#f6f6f2'); b.surf(S.paint).box(5.15, 0.14, 9.5, 0, 3.56, 2.2, '#fafaf6');
    /* the wheelhouse: a little higher, sloping windows in front */
    wall(-5, -2.3, 4.5, 1.78, 3.7); b.surf(S.plain).box(4.56, 0.8, 2.1, 0, 3.05, -3.6, '#1f2d34'); for (const z of [-4.7, -3.6, -2.5]) b.box(4.6, 0.84, 0.16, 0, 3.05, z, '#f6f6f2'); b.surf(S.paint).box(4.4, 0.95, 1.1, 0, 2.2, -5.4, '#f6f6f2').surf(S.plain).box(4.2, 1.1, 0.1, 0, 3.05, -5.35, '#1f2d34', 0, 0.42); for (const x of [-2.1, -0.7, 0.7, 2.1]) b.box(0.14, 1.12, 0.14, x, 3.05, -5.37, '#f6f6f2', 0, 0.42); b.surf(S.paint).box(4.8, 0.14, 3.6, 0, 3.75, -3.7, '#fafaf6');
    for (const [x, z, c] of [[-1.5, 1, '#f3f3ef'], [1.5, 1, '#f3f3ef'], [-1.5, 3, '#e0672b'], [1.5, 4.6, '#e0672b']]) b.surf(S.plain).box(1.1, 0.24, 0.7, x, 3.76, z, c); for (const x of [-1.7, 1.7]) b.add(new T.TorusGeometry(0.33, 0.1, 8, 16), '#e0492f', x, 3.92, -3.4, Math.PI / 2);
    b.cyl(0.04, 0.06, 0.8, 0, 4.1, -2.9, '#e4e2da', 6).box(1.1, 0.1, 0.16, 0, 4.3, -2.9, '#e4e2da').cyl(0.16, 0.2, 0.3, 0.9, 3.95, -4.6, '#d9d9d2', 8);
    /* the open deck aft: white rails and benches */
    rail(b, [[-2.6, 1.78, 6.8], [-2.55, 1.78, 10.2], [2.55, 1.78, 10.2], [2.6, 1.78, 6.8]], '#f0efe9', 1.1); rail(b, [[-2.3, 1.78, -5.4], [-1.5, 1.78, -8.6], [0, 1.78, -10.2], [1.5, 1.78, -8.6], [2.3, 1.78, -5.4]], '#f0efe9', 1.4); for (const z of [7.5, 8.7, 9.7]) b.box(3.6, 0.1, 0.42, 0, 2.2, z, '#f0efe9').box(3.6, 0.42, 0.08, 0, 2.45, z + 0.22, '#f0efe9').box(0.1, 0.42, 0.4, -1.6, 1.98, z, '#cfd2cf').box(0.1, 0.42, 0.4, 1.6, 1.98, z, '#cfd2cf');
    for (const s of [-1, 1]) for (const z of [-3.5, 0.5, 4.5, 7.8]) b.cyl(0.17, 0.17, 0.8, s * 3, 0.95, z, '#26292b', 8); b.cyl(0.04, 0.05, 2.5, 0, 3.05, 10.5, '#e4e2da', 6);
    { const u = 0.085, bar = (z, y, l, h, t, c) => b.box(t, h * u, l * u, 0, 4.25 - y * u, 10.54 + z * u, c); bar(11, 8, 22, 16, 0.03, '#ba0c2f'); bar(8, 8, 4, 16, 0.045, '#ffffff'); bar(11, 8, 22, 4, 0.045, '#ffffff'); bar(8, 8, 2, 16, 0.06, '#00205b'); bar(11, 8, 22, 2, 0.06, '#00205b'); }      // the Norwegian flag, 22 by 16, the cross towards the staff
    return b.mesh();
  }

  /** Coastal express, 122 m: black hull, red band, white decks full of cabin windows. */
  function coastal() {
    const G = new T.Group(), b = new Builder().surf(S.steel), g = new Builder(), out = (L, B, fine) => { const s = new T.Shape(); s.moveTo(-B / 2 * 0.86, -L / 2); s.lineTo(B / 2 * 0.86, -L / 2); s.lineTo(B / 2, -L / 2 + 9); s.lineTo(B / 2, L * 0.2); s.quadraticCurveTo(B / 2 * fine, L * 0.42, 0, L / 2); s.quadraticCurveTo(-B / 2 * fine, L * 0.42, -B / 2, L * 0.2); s.lineTo(-B / 2, -L / 2 + 9); s.closePath(); return s; }, lay = (s, y, h, c, z = 0) => b.add(new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), c, 0, y, z);
    lay(out(116, 18.6, 0.8), -2, 3.4, '#8a2b24'); lay(out(119, 19.2, 0.82), 1.4, 4.4, '#1a1c1f'); lay(out(121, 19.5, 0.86), 5.8, 0.9, '#c8332b'); lay(out(122, 19.5, 0.9), 6.7, 2.6, '#f4f2ea'); lay(out(121, 19, 0.9), 9.3, 0.2, '#6f8f7a');
    const win = (y, z0, z1, x) => { for (let z = z0; z <= z1; z += 3.2) for (const s of [-1, 1]) (Math.sin(z * 7.3 + y * 3 + s) > -0.35 ? g : b).box(0.24, 1.15, 1.7, s * x, y, z, '#33424a'); };
    b.surf(S.steel).box(18.4, 2.9, 88, 0, 10.8, 3, '#f7f5ee').box(18.4, 2.9, 82, 0, 13.7, 5, '#f7f5ee').box(16.6, 2.9, 74, 0, 16.6, 7, '#f7f5ee').box(15.2, 2.8, 58, 0, 19.4, 6, '#f7f5ee').surf(S.plain);
    for (const [y, w, l, z] of [[12.3, 19.2, 90, 3], [15.2, 19.2, 84, 5], [18.1, 18, 77, 7], [20.9, 16, 60, 6]]) b.box(w, 0.22, l, 0, y, z, '#dcd9ce');
    win(8, -34, 46, 9.72); win(10.9, -39, 45, 9.25); win(13.8, -34, 44, 9.25); win(16.7, -28, 42, 8.35); win(19.5, -21, 33, 7.65);
    b.box(19.4, 2.7, 6.5, 0, 19.6, -31, '#f7f5ee').box(19.5, 1.1, 6.6, 0, 20, -31, '#1d2a30').box(20, 0.3, 7.4, 0, 21.1, -31, '#f7f5ee'); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -12 + i * 12; b.surf(S.steel).cyl(1.3, 1.3, 7.4, s * 9.2, 17, z, '#e8702a', 8, Math.PI / 2).surf(S.plain).box(0.3, 2.8, 0.3, s * 8.6, 18.4, z - 3, '#f7f5ee').box(0.3, 2.8, 0.3, s * 8.6, 18.4, z + 3, '#f7f5ee'); }
    b.surf(S.steel).box(7, 8, 9, 0, 24.6, 14, '#c8332b').box(7.1, 1.7, 9.1, 0, 25.6, 14, '#f7f5ee').box(7.1, 1.3, 9.1, 0, 28, 14, '#1a1c1f').surf(S.plain); for (const x of [-1.7, 1.7]) b.cyl(0.6, 0.7, 3, x, 29.6, 15, '#2a2c2d', 10); b.cyl(0.25, 0.5, 11, 0, 26.4, -26, '#f7f5ee', 8).box(6, 0.3, 0.3, 0, 28.6, -26, '#f7f5ee').box(3.6, 0.35, 0.4, 0, 30.6, -26.4, '#e9e6dc').cyl(1.1, 1.1, 1.6, 3.6, 23, -28, '#f3f1ea', 12);
    b.surf(S.steel).cyl(0.4, 0.8, 10, 0, 14, -45, '#e8b52c', 8).beam([0, 13, -45], [0, 21, -56], 0.6, '#e8b52c').surf(S.plain); rail(b, [[-8, 9.5, -41], [-5.6, 9.5, -50], [0, 9.5, -59], [5.6, 9.5, -50], [8, 9.5, -41]], '#f0ede2', 3); rail(b, [[-9, 9.5, 48], [-8, 9.5, 60], [8, 9.5, 60], [9, 9.5, 48]], '#f0ede2', 3);
    G.add(b.mesh()); const gm = Mat.lit(new T.MeshLambertMaterial({ color: '#33424a', emissive: '#ffcd86', emissiveIntensity: 0, side: T.DoubleSide })); glow.mats.push(gm); G.add(new T.Mesh(g.geometry(), gm)); return G;
  }

  /** Lorry with a trailer, nose towards -z. `load`: 0 empty flatbed, 1 container, 2 box body. */
  function truck(b, x, y, z, cab, load, color) {
    b.surf(Mat.SURF.steel).box(2.5, 2.7, 2.2, x, y + 2, z - 7, cab).box(2.4, 0.5, 4.2, x, y + 0.9, z - 6, '#2d3133').surf(0).box(2.3, 0.95, 0.1, x, y + 2.6, z - 8.12, '#1d2a30').box(2.54, 0.75, 0.9, x, y + 2.6, z - 7.4, '#1d2a30');
    b.box(2.4, 0.35, 12.4, x, y + 1.25, z + 1.6, '#3b3f40');
    if (load) b.surf(load === 1 ? Mat.SURF.cladding : Mat.SURF.steel).box(2.46, 2.65, 12.2, x, y + 2.75, z + 1.6, color).surf(0);
    for (const o of [-7.2, -4.4, 4.6, 5.9]) b.cyl(0.52, 0.52, 2.5, x, y + 0.52, z + o, '#17191a', 10, 0, Math.PI / 2);
  }

  /** Freight train, about 230 m, nose towards -x at the origin. */
  function train(seed, cars = 14, color = '#c8332b') {
    const b = new Builder().surf(Mat.SURF.steel), G = new T.Group(), R = rng(seed), list = [];
    b.box(17, 2.7, 2.9, 9, 2.75, 0, color).box(3.2, 1.2, 2.8, 2.4, 4.6, 0, color).box(11, 0.9, 1.7, 10.5, 4.5, 0, '#5d6468').surf(0).box(0.12, 0.95, 2.4, 0.76, 4.65, 0, '#1d2a30').box(1.5, 0.8, 2.86, 2.4, 4.7, 0, '#1d2a30').box(17.1, 0.35, 2.95, 9, 1.75, 0, '#f1efe7').box(0.2, 0.5, 2.6, 0.45, 1.6, 0, '#e8b52c');
    for (let i = 0; i < 4; i++) b.cyl(0.4, 0.4, 0.1, 6 + i * 3, 5.05, 0, '#2a2c2d', 12);
    const bogie = x => { b.box(2.6, 0.5, 2, x, 0.8, 0, '#2d3133'); for (const o of [-0.9, 0.9]) b.cyl(0.46, 0.46, 1.7, x + o, 0.46, 0, '#17191a', 10, Math.PI / 2); };
    bogie(4); bogie(14);
    for (let k = 0; k < cars; k++) { const x = 25.5 + k * 14.4; b.surf(Mat.SURF.steel).box(13.4, 0.45, 2.5, x, 1.25, 0, '#6b4636').surf(0).box(1.2, 0.2, 0.3, x - 7.2, 1.1, 0, '#2d3133'); bogie(x - 4.8); bogie(x + 4.8); if (R() < 0.9) list.push([x, 2.8, 0, 1]); }
    G.add(b.mesh(), containers(list, seed + 5)); return G;
  }

  /** Ship-to-shore crane. Stands on the quay (y=0 is the rail), boom over the water at +z. */
  function crane(color) {
    const b = new Builder().surf(Mat.SURF.steel), W = 9, G = 26;
    for (const x of [-W, W]) {
      for (const z of [0, -G]) b.box(1.7, 42, 1.7, x, 21, z, color).box(4, 2, 3, x, 1, z, '#3b3f40');
      b.box(1.4, 2, G, x, 13, -G / 2, color).box(1.4, 2, G, x, 41, -G / 2, color).beam([x, 14, -G], [x, 40, 0], 1, color);
      b.box(1.2, 2.2, 96, x * 0.35, 44, 4, color).beam([x * 0.35, 64, -2], [x * 0.35, 45, 48], 0.5, color).beam([x * 0.35, 64, -2], [x * 0.35, 45, 24], 0.5, color).beam([x * 0.35, 64, -2], [x * 0.35, 45, -42], 0.5, color);
      b.beam([x, 42, 0], [x * 0.35, 65, -2], 1.1, color).beam([x, 42, -G], [x * 0.35, 65, -2], 0.7, color);
    }
    for (const z of [0, -G]) b.box(W * 2, 2, 1.4, 0, 13, z, color).box(W * 2, 2, 1.4, 0, 41, z, color);
    b.box(7, 1, 1, 0, 65, -2, color).box(9, 5, 12, 0, 47, -34, '#f3f1ea');
    const g = new T.Group(); g.add(b.mesh());
    const t = new Builder(); t.box(6, 1.6, 5, 0, 0, 0, '#3b3f40').box(2.6, 2.6, 2.6, 2.6, -2, 0, '#f3f1ea').box(2.4, 0.5, 12, 0, -16, 0, '#e8b52c', Math.PI / 2);
    for (const x of [-1, 1]) t.box(0.12, 15, 0.12, x, -8, 0, '#222');
    const trolley = t.mesh(); trolley.position.set(0, 42.4, 20); g.add(trolley); g.userData.trolley = trolley;
    return g;
  }

  /* Parked cars, plain 1980s shapes: a saloon and an estate, nose towards -z. Only the parts that are pure white take the paint of the car; glass, tyres and lamps keep their own colour. */
  const CAR_COLORS = ['#eceae3', '#c3c7c9', '#8b8f91', '#3a3f43', '#1f2326', '#9e2b25', '#2c4c74', '#4f6650', '#c9b58c', '#7a2230', '#6d4a34', '#7f9db5', '#c08a35'];
  let carKit;
  function carShape(estate) {
    const b = new Builder(), W = '#ffffff', GLASS = '#26323a', DARK = '#1b1d1f', back = 2.26;
    /* a flat piece from its corners, turned so that it faces away from (0, cy, cz) */
    const piece = (L, col, cy, cz) => {
      const pos = [], A = new T.Vector3(), B = new T.Vector3(), N = new T.Vector3(), m = L.reduce((a, p) => a.map((v, i) => v + p[i] / L.length), [0, 0, 0]);
      A.set(L[1][0] - L[0][0], L[1][1] - L[0][1], L[1][2] - L[0][2]); B.set(L[2][0] - L[0][0], L[2][1] - L[0][1], L[2][2] - L[0][2]); N.crossVectors(A, B);
      const Q = N.x * m[0] + N.y * (m[1] - cy) + N.z * (m[2] - cz) < 0 ? L.slice().reverse() : L; for (let i = 2; i < Q.length; i++) pos.push(...Q[0], ...Q[i - 1], ...Q[i]);
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); b.add(g, col);
    };
    /* the body: one section after another from nose to tail, [z, height of the top, half the width] */
    const S = [[-2.24, 0.72, 0.76], [-2.05, 0.8, 0.82], [-0.78, 0.9, 0.84], [1.5, 0.92, 0.84], [2.1, estate ? 0.92 : 0.9, 0.82], [back, estate ? 0.9 : 0.86, 0.78]];
    const cut = ([z, y, w]) => [[-w + 0.05, 0.27, z], [-w, 0.52, z], [-w, 0.64, z], [-w + 0.08, y, z], [w - 0.08, y, z], [w, 0.64, z], [w, 0.52, z], [w - 0.05, 0.27, z]], C = S.map(cut);
    for (let i = 1; i < C.length; i++) for (let k = 0; k < 7; k++) piece([C[i - 1][k], C[i - 1][k + 1], C[i][k + 1], C[i][k]], W, 0.55, (S[i][0] + S[i - 1][0]) / 2);
    piece(C[0], W, 0.5, 0); piece(C[C.length - 1], W, 0.5, 0);
    /* the cabin leans in towards the roof; the windows lie on it, so that painted pillars stay between them */
    const y0 = 0.89, y1 = 1.4, w0 = 0.76, w1 = 0.6, f0 = -0.86, f1 = -0.2, r0 = estate ? 2.2 : 1.62, r1 = estate ? 1.92 : 1.0, at = (x, t, h, o = 0) => [x * (w0 + (w1 - w0) * h + o), y0 + (y1 - y0) * h, (f0 + (f1 - f0) * h) * (1 - t) + (r0 + (r1 - r0) * h) * t];
    for (const x of [-1, 1]) piece([at(x, 0, 0), at(x, 1, 0), at(x, 1, 1), at(x, 0, 1)], W, 1.1, 0.5);
    piece([at(-1, 0, 1), at(1, 0, 1), at(1, 1, 1), at(-1, 1, 1)], W, 1, 0.5);
    for (const t of [0, 1]) { piece([at(-1, t, 0), at(1, t, 0), at(1, t, 1), at(-1, t, 1)], W, 1, 0.5); piece([[-0.88, 0.1], [0.88, 0.1], [0.86, 0.88], [-0.86, 0.88]].map(([x, h]) => { const p = at(x, t, h); return [p[0], p[1] + 0.012, p[2] + (t ? 0.02 : -0.02)]; }), GLASS, 1, 0.5); }
    for (const [t0, t1] of estate ? [[0.05, 0.31], [0.345, 0.62], [0.655, 0.94]] : [[0.06, 0.45], [0.49, 0.86]]) for (const x of [-1, 1]) piece([at(x, t0, 0.12, 0.015), at(x, t1, 0.12, 0.015), at(x, t1, 0.86, 0.015), at(x, t0, 0.86, 0.015)], GLASS, 1.1, 0.5);
    /* bumpers, grille, lamps, number plates, a dark strip along the doors */
    b.box(1.62, 0.17, 0.2, 0, 0.42, -2.27, '#3a3d3f').box(1.62, 0.17, 0.2, 0, 0.42, back + 0.03, '#3a3d3f');
    const flat = (x0, x1, a, c, z, col) => piece([[x0, a, z], [x1, a, z], [x1, c, z], [x0, c, z]], col, 0.5, 0);
    flat(-0.66, 0.66, 0.52, 0.69, -2.255, DARK); flat(-0.24, 0.24, 0.36, 0.47, -2.385, '#e9e9e4'); flat(-0.24, 0.24, 0.53, 0.64, back + 0.015, '#e9e9e4');
    for (const e of [-1, 1]) { flat(e * 0.4, e * 0.64, 0.535, 0.675, -2.27, '#f4efdc'); flat(e * 0.65, e * 0.74, 0.535, 0.675, -2.27, '#d98a2b'); flat(e * 0.44, e * 0.74, 0.55, 0.76, back + 0.015, '#a81f1a'); piece([[e * 0.856, 0.52, -1.0], [e * 0.856, 0.52, 0.9], [e * 0.856, 0.58, 0.9], [e * 0.856, 0.58, -1.0]], DARK, 0.5, 0); b.box(0.16, 0.11, 0.08, e * 0.86, 0.98, -0.6, DARK); }
    /* wheels under dark arches, with pale hubs */
    for (const z of [-1.42, 1.3]) { b.cyl(0.31, 0.31, 1.7, 0, 0.31, z, '#141617', 10, 0, Math.PI / 2); for (const e of [-1, 1]) { const disc = (r, x, n, a, col) => piece(Array.from({ length: n }, (_, i) => { const v = a * i / (a > 6 ? n : n - 1); return [e * x, 0.31 + Math.sin(v) * r, z + Math.cos(v) * r]; }), col, 0.4, z); disc(0.38, 0.845, 7, Math.PI, DARK); disc(0.155, 0.866, 7, Math.PI * 2, '#8d9294'); } }
    return b.geometry();
  }
  /** Cars standing at [x, y, z, turn, colour]; about every third is an estate. */
  function cars(list, seed, shadow = false) {
    if (!carKit) {
      const mat = Mat.lit(new T.MeshLambertMaterial({ vertexColors: true })), lit = mat.onBeforeCompile;
      mat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', 'vColor=mix(color,instanceColor,step(.99,min(color.r,min(color.g,color.b))));'); lit(sh); };
      mat.customProgramCacheKey = () => 'cars'; carKit = { mat, shapes: [carShape(false), carShape(true)] };
    }
    const R = rng(seed), G = new T.Group(), M = new T.Matrix4(), c = new T.Color(), sort = [[], []]; for (const p of list) sort[R() < 0.36 ? 1 : 0].push(p);
    sort.forEach((L, k) => { if (!L.length) return; const m = new T.InstancedMesh(carKit.shapes[k], carKit.mat, L.length); L.forEach(([x, y, z, a, col], i) => { m.setMatrixAt(i, M.makeRotationY(a).setPosition(x, y, z)); m.setColorAt(i, c.set(col)); }); m.castShadow = shadow; m.computeBoundingSphere(); G.add(m); });
    return G;
  }

  window.Models = { rng, Builder, canvasTex, containers, cars, CAR_COLORS, truck, train, ship, tug, lighthouse, buoy, ferry, catamaran, launch, coastal, bulker, rig, barge, crane, glow, hullWidth };
})();
