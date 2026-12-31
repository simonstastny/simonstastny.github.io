/* Trondheim port: everything that lies moored and can be pushed about. The simulation decides where a boat is (`s.adrift`, see `loose` in sim.js); this file draws the small boats
 * and moves what is drawn. Hundreds of boats share a few big meshes: `Builder.tie(craft)` remembers which corners belong to which boat, and only those of a boat that was hit are moved. */
(function () {
  'use strict';
  const T = THREE, S = Mat.SURF, dark = '#26343b';

  /** Flat faces between points [starboard, up, forward], one list for each colour. `out` tells which way a face looks. */
  function skin() {
    const by = new Map();
    return {
      face(col, P, out) {
        const l = by.get(col) || by.set(col, []).get(col), [a, b, c] = P, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], Q = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? P : [...P].reverse();      // forward is -z in the picture, which turns every face round
        for (let i = 2; i < Q.length; i++) for (const p of [Q[0], Q[i - 1], Q[i]]) l.push(p[0], p[1], -p[2]); return this;
      },
      /** A block that may be narrower at the top or lean: half widths and lengths [half width, aft, forward] at the bottom and at the top. */
      block(col, y0, [w0, a0, f0], y1, [w1, a1, f1], roof = col) {
        const lo = [[-w0, y0, a0], [w0, y0, a0], [w0, y0, f0], [-w0, y0, f0]], hi = [[-w1, y1, a1], [w1, y1, a1], [w1, y1, f1], [-w1, y1, f1]], O = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face(col, [lo[i], lo[j], hi[j], hi[i]], O[i]); } return this.face(roof, hi, [0, 1, 0]);
      },
      lay(b, { x, z, psi }) { for (const [col, l] of by) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(l, 3)); g.computeVertexNormals(); b.add(g, col, x, 0, z, 0, -psi, 0); } },
    };
  }

  /* The hull, from the transom (0) to the bow (1): half breadth at the deck, for a sailing boat and for a motor boat */
  const FORM = { sail: [[0, 0.62], [0.22, 0.9], [0.45, 1], [0.66, 0.9], [0.84, 0.56], [1, 0.03]], motor: [[0, 0.9], [0.3, 1], [0.55, 0.99], [0.75, 0.82], [0.9, 0.48], [1, 0.03]] };
  /** A small boat of L by W metres: `sail`, `cabin` or `open`. `look`: hull colour, colour of the sail cover or the stripe, and a number from 0 to 1 for small differences. */
  function small(b, at, kind, L, W, [hull, trim, luck]) {
    const sail = kind === 'sail', open = kind === 'open', F = FORM[sail ? 'sail' : 'motor'], w = W / 2, h = sail ? 0.55 + L * 0.055 : open ? 0.62 + L * 0.02 : 0.6 + L * 0.06, k = skin(), rise = t => h * (1 + (sail ? 0.22 : 0.34) * Math.max(0, t - 0.35) ** 1.5);
    /* rows of the side, from under water to the rail: how high, how wide, how far the bow leans back there */
    const rows = [[-0.3, 0.62, 0.2], [0.1, 0.84, 0.13], [0.78, 0.985, 0.03], [0.88, 0.99, 0.015], [1, 1, 0]], pt = ([t, m], [y, q, back], e) => [e * w * m * q, y < 0.2 ? y : y * rise(t), -L / 2 + t * L * (1 - back * (sail ? 1 : 0.8)) + (sail ? (1 - q) * 0.06 * L * (1 - t) : 0)], white = '#f1efe8', cols = [hull === '#2a4560' ? '#7a2c28' : '#2c4056', hull, hull === white || hull === '#f4f2ea' ? trim : '#e9e6da', hull];
    for (const e of [-1, 1]) for (let i = 1; i < F.length; i++) for (let j = 1; j < rows.length; j++) k.face(cols[j - 1], [pt(F[i - 1], rows[j - 1], e), pt(F[i], rows[j - 1], e), pt(F[i], rows[j], e), pt(F[i - 1], rows[j], e)], [e, 0, 0.2]);
    for (let j = 1; j < rows.length; j++) k.face(j === 1 ? cols[0] : hull, [pt(F[0], rows[j - 1], -1), pt(F[0], rows[j - 1], 1), pt(F[0], rows[j], 1), pt(F[0], rows[j], -1)], [0, 0, -1]);
    const deck = sail && luck < 0.35 ? '#b8925f' : '#e4e0d4', low = 0.09, half = f => { const t = (f + L / 2) / L; let i = 1; while (i < F.length - 1 && F[i][0] < t) i++; const [a, c] = [F[i - 1], F[i]]; return w * (a[1] + (c[1] - a[1]) * (t - a[0]) / (c[0] - a[0])); }, y = f => rise((f + L / 2) / L) - low;
    for (let i = 1; i < F.length; i++) { const q = F.slice(i - 1, i + 1).map(([t, m]) => [w * m * 0.97, rise(t) - low, -L / 2 + t * L * 0.995]); k.face(deck, [[-q[0][0], q[0][1], q[0][2]], q[0], q[1], [-q[1][0], q[1][1], q[1][2]]], [0, 1, 0]); }
    if (sail) {
      const m = L * 0.09, aft = -L * 0.12, fore = L * 0.24, c = y(0), r = half(fore) * 0.55;                         // the cabin roof, the cockpit behind it, then mast, boom and stays
      k.block(white, c, [w * 0.62, aft, fore], c + 0.4, [w * 0.5, aft + 0.05, fore - L * 0.05]);
      for (const e of [-1, 1]) k.face(dark, [[e * (w * 0.6 + 0.02), c + 0.13, aft + L * 0.03], [e * (w * 0.6 + 0.02), c + 0.13, fore - L * 0.09], [e * (w * 0.55 + 0.02), c + 0.3, fore - L * 0.1], [e * (w * 0.55 + 0.02), c + 0.3, aft + L * 0.04]], [e, 0, 0]);
      const back = -L * 0.43; k.face('#8b7a60', [[-w * 0.4, c + 0.03, back], [w * 0.4, c + 0.03, back], [w * 0.4, c + 0.03, aft - 0.05], [-w * 0.4, c + 0.03, aft - 0.05]], [0, 1, 0]); for (const e of [-1, 1]) k.block(white, c, [0.1, back, aft], c + 0.28, [0.07, back, aft]);
      k.lay(b.surf(S.plain), at); const sn = Math.sin(at.psi), cs = Math.cos(at.psi), q = (u, v, f) => [at.x + u * cs + f * sn, v, at.z + u * sn - f * cs], top = L * 1.38, alu = '#d4d7d6';
      for (const e of [-1, 1]) b.beam(q(e * w * 0.47, c + 0.15, back), q(e * w * 0.47, c + 0.15, aft), 0.24, white);
      const p = q(0, (c + 0.3 + top) / 2, m); b.cyl(0.05, 0.085, top - c - 0.3, ...p, alu, 6).beam(q(0, c + 1.25, m - 0.1), q(0, c + 1.2, back + L * 0.05), 0.1, alu).beam(q(0, c + 1.42, m - 0.15), q(0, c + 1.34, back + L * 0.08), 0.25, trim).beam(q(-w * 0.42, top * 0.56, m), q(w * 0.42, top * 0.56, m), 0.05, alu);
      const wire = '#8d9698'; b.beam(q(0, y(L * 0.47) + 0.1, L * 0.47), q(0, top * 0.96, m), 0.055, luck < 0.5 ? '#e6e3d8' : trim).beam(q(0, h, -L * 0.48), q(0, top, m), 0.025, wire); for (const e of [-1, 1]) b.beam(q(e * w * 0.94, h, m - 0.15), q(e * w * 0.42, top * 0.56, m), 0.025, wire).beam(q(e * w * 0.42, top * 0.56, m), q(0, top * 0.97, m), 0.025, wire);
      b.beam(q(-r * 0.7, y(L * 0.42) + 0.6, L * 0.4), q(0, y(L * 0.48) + 0.62, L * 0.49), 0.04, alu).beam(q(r * 0.7, y(L * 0.42) + 0.6, L * 0.4), q(0, y(L * 0.48) + 0.62, L * 0.49), 0.04, alu);
      return;
    }
    if (open) {
      const a = -L * 0.44, f = L * 0.26; k.face('#9b8f78', [[-w * 0.72, y(a) + 0.03, a], [w * 0.72, y(a) + 0.03, a], [w * 0.7, y(f) + 0.03, f], [-w * 0.7, y(f) + 0.03, f]], [0, 1, 0]).block(white, y(0), [w * 0.3, -L * 0.04, L * 0.07], y(0) + 0.6, [w * 0.24, -L * 0.03, L * 0.05]).block(dark, y(0) + 0.6, [w * 0.26, L * 0.03, L * 0.05], y(0) + 0.95, [w * 0.24, 0, L * 0.02]);
      for (const v of [-0.3, -0.16]) k.block('#c9b48c', y(0), [w * 0.7, v * L, v * L + 0.35], y(0) + 0.3, [w * 0.7, v * L, v * L + 0.35]);
    } else {
      /* the low cabin in front, the wheelhouse with leaning windows, its roof, and the bench behind */
      const c = y(0), a = -L * 0.2, f = L * 0.12, high = L > 10 ? 1.5 : 1.3; k.block(white, c, [half(L * 0.3) * 0.72, f - 0.1, L * 0.32], c + 0.42, [half(L * 0.3) * 0.6, f - 0.1, L * 0.24]).block(white, c, [w * 0.74, a, f + L * 0.05], c + high * 0.5, [w * 0.7, a, f + L * 0.02]).block(dark, c + high * 0.5, [w * 0.69, a + 0.1, f + L * 0.015], c + high, [w * 0.6, a + 0.15, f - L * 0.07]).block('#e6e3da', c + high, [w * 0.68, a - L * 0.05, f - L * 0.045], c + high + 0.09, [w * 0.64, a - L * 0.05, f - L * 0.05]);
      k.block('#c9c3b2', c, [w * 0.7, -L * 0.45, -L * 0.38], c + 0.4, [w * 0.7, -L * 0.45, -L * 0.39]); k.block('#a98f70', 0.25, [w * 0.7, -L / 2 - 0.6, -L / 2 + 0.05], 0.37, [w * 0.7, -L / 2 - 0.6, -L / 2 + 0.05]);
    }
    k.lay(b.surf(S.plain), at); const sn = Math.sin(at.psi), cs = Math.cos(at.psi), q = (u, v, f) => [at.x + u * cs + f * sn, v, at.z + u * sn - f * cs];
    if (open) b.box(0.42, 0.95, 0.5, ...q(0, h + 0.1, -L / 2 - 0.12), '#23282b', -at.psi); else { b.cyl(0.03, 0.04, 1.4, ...q(0, y(0) + 2.3, -L * 0.08), '#dfe2e2', 5); for (const e of [-1, 1]) b.beam(q(e * w * 0.55, y(L * 0.3) + 0.6, L * 0.3), q(0, y(L * 0.46) + 0.55, L * 0.485), 0.04, '#d4d7d6'); }
  }

  /* what is drawn, for every boat that has been moved */
  const moved = new Map(), P = new T.Matrix4(), Q = new T.Matrix4(), v = new T.Vector3();
  function put(c, a) {                                                       // `a`: where the boat is now, or nothing for her old place
    const turn = a ? a.psi - c.psi : 0, heel = a ? Math.max(-0.16, Math.min(0.16, a.heel || 0)) : 0, x = a ? a.x : c.x, z = a ? a.z : c.z;
    P.makeRotationY(-c.psi - turn).multiply(Q.makeRotationZ(heel)).setPosition(x, 0, z).multiply(Q.makeRotationY(c.psi)).multiply(Q.makeTranslation(-c.x, 0, -c.z)); const e = P.elements;
    for (const p of c.parts || []) {
      if (p.object) { p.was ||= (p.object.updateMatrix(), p.object.matrix.clone()); Q.copy(P).multiply(p.was).decompose(p.object.position, p.object.quaternion, v); continue; }
      const A = p.mesh.geometry.attributes, X = A.position.array, N = A.normal.array, i0 = p.a, i1 = p.a + p.n; p.p ||= X.slice(i0, i1); p.q ||= N.slice(i0, i1);
      for (let i = 0; i < p.n; i += 3) {
        const x = p.p[i], y = p.p[i + 1], z = p.p[i + 2]; let k = 1; if (p.rope) { const [s, q] = p.rope, dx = q[0] - s[0], dz = q[1] - s[1]; k = 1 - Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz))); }      // a rope follows with one end only
        X[i0 + i] = x + (e[0] * x + e[4] * y + e[8] * z + e[12] - x) * k; X[i0 + i + 1] = y + (e[1] * x + e[5] * y + e[9] * z + e[13] - y) * k; X[i0 + i + 2] = z + (e[2] * x + e[6] * y + e[10] * z + e[14] - z) * k;
        const a = p.q[i], b = p.q[i + 1], c = p.q[i + 2]; N[i0 + i] = e[0] * a + e[4] * b + e[8] * c; N[i0 + i + 1] = e[1] * a + e[5] * b + e[9] * c; N[i0 + i + 2] = e[2] * a + e[6] * b + e[10] * c;
      }
      for (const t of [A.position, A.normal]) { t.addUpdateRange(i0, p.n); t.needsUpdate = true; } p.mesh.frustumCulled = false;
    }
  }
  /** Puts every boat where the simulation has it. Cheap when nothing has been hit. */
  function follow(s) {
    for (const [c, a] of moved) if (s.adrift[c.id] !== a) { put(c); moved.delete(c); }
    for (const id in s.adrift) { const c = Sim.LOOSE[id]?.craft, a = s.adrift[id]; if (!c || moved.has(c) && a.still && a.drawn) continue; put(c, a); a.drawn = a.still; moved.set(c, a); }
  }
  /** Says that a whole model is what is drawn for a boat. */
  const model = (craft, object) => { if (craft) (craft.parts ||= []).push({ object }); return object; };
  window.Afloat = { small, follow, model };
})();
