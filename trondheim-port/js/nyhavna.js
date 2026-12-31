/* Trondheim port: Nyhavna and the Turistkai in Trondheim, built after an aerial photo, and the cruise pier off Brattøra: the big jib crane,
 * the barges in Dora I, and the light on the breakwater. The pier between Dora I and Dora II is in kaia.js. */
(function () {
  'use strict';
  const S = Mat.SURF, { Builder, rng } = Models, Y = 4, RY = -0.1667;
  /** The pier has its own axes: u metres north along the west quay, v metres in from it. */
  const at = (u, v) => [1265 + 0.1659 * u + 0.9862 * v, -513.5 - 0.9862 * u + 0.1659 * v], p3 = (u, v, y) => { const p = at(u, v); return [p[0], y, p[1]]; };

  /** White level-luffing jib crane on a portal, some 45 m high, looking out along `a` (0 is north up the pier). */
  function jib(b, P, u, v, a, k = 1, white = '#e8e8e2', house = '#c9542c') {
    const c = Math.cos(a), s = Math.sin(a), q = (f, o, y) => p3(u + (f * c - o * s) * k, v + (f * s + o * c) * k, Y + y * k), bar = (m, n, t, col = white) => b.beam(m, n, t * k, col), base = (f, o, y) => p3(u + f * k, v + o * k, Y + y * k);
    b.surf(S.steel); for (const f of [-5, 5]) for (const o of [-4.6, 4.6]) { bar(base(f, o, 0.8), base(f * 0.62, o * 0.62, 11), 0.9); const w = base(f, o, 0.7); b.box(1.8 * k, 1.4 * k, 4 * k, ...w, '#30383b', RY); }
    for (const o of [-4.6, 4.6]) { bar(base(-5, o, 2.2), base(5, o, 2.2), 0.6); bar(base(-5, o, 2.2), base(3.1, o * 0.62, 11), 0.3); } for (const f of [-5, 5]) bar(base(f, -4.6, 5.4), base(f, 4.6, 5.4), 0.5);
    { const p = base(0, 0, 11.4); b.box(8 * k, 1.1 * k, 8 * k, ...p, white, RY).cyl(2.3 * k, 2.6 * k, 2.6 * k, p[0], p[1] + 1.8 * k, p[2], '#59646a', 16); }
    { const p = q(-2.6, 0, 16.4); b.box(5.4 * k, 4.6 * k, 9 * k, ...p, house, RY - a); const r = q(-2.6, 0, 18.9); b.box(5.8 * k, 0.3 * k, 9.4 * k, ...r, '#8d9294', RY - a); const g = q(3.2, 2.2, 16.2); b.box(2.2 * k, 2.6 * k, 2.6 * k, ...g, '#dfe3e2', RY - a).surf(S.plain).box(2.3 * k, 1.2 * k, 2.7 * k, g[0], g[1] + 0.3 * k, g[2], '#22343c', RY - a).surf(S.steel); }
    const T = q(-3.4, 0, 33); for (const o of [-1.9, 1.9]) { bar(q(1.2, o, 18.6), T, 0.55); bar(q(-6, o, 18.6), T, 0.55); } for (let i = 1; i < 4; i++) { const t = i / 4, m = (f, o) => q(f + (-3.4 - f) * t, o * (1 - t), 18.6 + 14.4 * t); bar(m(1.2, -1.9), m(-6, 1.9), 0.25); bar(m(1.2, 1.9), m(-6, -1.9), 0.25); }
    const top = q(13.5, 0, 44), foot = o => q(2.6, o, 18.4); for (const o of [-1.7, 1.7]) bar(foot(o), top, 0.6); for (let i = 1; i < 8; i++) { const t = i / 8, m = (o, j) => q(2.6 + 10.9 * j, o * (1 - j), 18.4 + 25.6 * j); bar(m(-1.7, t), m(1.7, t), 0.22); bar(m(i % 2 ? -1.7 : 1.7, t), m(i % 2 ? 1.7 : -1.7, t + 0.12), 0.2); }
    const tail = q(6.5, 0, 42.6), nose = q(24, 0, 37.5); bar(tail, top, 0.9); bar(top, nose, 0.7); bar(T, tail, 0.35); bar(tail, q(13, 0, 40), 0.3); bar(q(13, 0, 40), nose, 0.35); { const p = q(-9, 0, 27); b.box(3.4 * k, 3 * k, 4 * k, ...p, '#70797c', RY - a); bar(p, T, 0.5); }
    b.surf(S.plain); bar(nose, q(24, 0, 11), 0.12, '#2b3032'); b.box(0.9 * k, 1.5 * k, 0.9 * k, ...q(24, 0, 10.4), '#d9a62e'); bar(q(0, 2.9, 11.8), base(3.4, 3.2, 1), 0.35, '#8d9294');
    P.lamps.push({ p: top, c: '#ff3b2a', s: 7, blink: 2.4, off: 0.6 }, { p: q(4, 0, 15), c: '#ffe7bd', s: 9, r: 70, k: 1.1 });
  }

  /** Open iron barge, moored; seen from above it is a rusty trough. */
  function barge(b, { x, z, psi, L, B }, hull, load) {
    const t = -psi, c = Math.cos(psi), s = Math.sin(psi), q = (o, f) => [x + o * c + f * s, z + o * s - f * c], part = (o, f, w, h, d, y, col) => { const p = q(o, f); b.box(w, h, d, p[0], y, p[1], col, t); };
    b.surf(S.worn); part(0, 0, B, 1.4, L, 0.1, hull); for (const e of [-1, 1]) { part(e * (B / 2 - 0.4), 0, 0.8, 2.6, L, 1.6, hull); part(0, e * (L / 2 - 2), B, 2.6, 4, 1.6, hull); }
    b.surf(S.ground); part(0, 0, B - 1.6, 0.8, L - 8, 1.1, load); b.surf(S.plain); for (const e of [-1, 1]) for (const f of [-0.42, 0.42]) { const p = q(e * (B / 2 - 0.9), f * L); b.cyl(0.25, 0.3, 0.8, p[0], 3.2, p[1], '#23282a', 8); }
  }

  /** The small white light with a red top at the end of the breakwater. The lamp is 11 m above the water. */
  function light(b, P, x, z) {
    b.surf(S.concrete).cyl(4.4, 4.8, 1.6, x, Y + 0.6, z, '#a9a497', 20).surf(S.plaster).cyl(1.45, 1.9, 6, x, Y + 4.4, z, '#f4f2ea', 20).surf(S.plain).box(0.9, 1.9, 0.3, x + 1.3, Y + 2.4, z + 1.3, '#7d2b22', 0.785);
    b.surf(S.paint).cyl(2.25, 1.9, 0.35, x, Y + 7.5, z, '#c8332b', 20).cyl(1.15, 1.2, 0.7, x, Y + 8, z, '#c8332b', 16).surf(S.plain).cyl(0.95, 0.95, 1.4, x, Y + 9, z, '#26363d', 14).surf(S.paint).cyl(0.25, 1.5, 1.2, x, Y + 10.3, z, '#c8332b', 16).surf(S.plain).cyl(0.05, 0.05, 1.4, x, Y + 11.4, z, '#3b3f40', 5);
    for (let i = 0; i < 12; i++) { const a = i * 0.5236, n = a + 0.5236, r = 2.1, e = q => [x + Math.cos(q) * r, z + Math.sin(q) * r], p = e(a), m = e(n); b.beam([p[0], Y + 7.6, p[1]], [p[0], Y + 8.7, p[1]], 0.08, '#e9e6dc').beam([p[0], Y + 8.7, p[1]], [m[0], Y + 8.7, m[1]], 0.08, '#e9e6dc'); }
    P.lamps.push({ p: [x, Y + 9, z], c: '#fff1d6', s: 17, blink: 4, off: 0, day: 1 });
  }

  /** The Turistkai off Brattøra: a solid concrete pier head with two gangways, rubble along the shore, the coach park on the mole and the cruise terminal. */
  const cruise = D => D.piers.find(s => Sim.decode(s).some(p => p[0] === 216.5 && p[1] === -475));
  function turistkai(b, P, G, kit, D) {
    const Q = kit.wind(Sim.decode(cruise(D))), R = rng(29), B = Sim.ROUTES.turist.berth, c = Math.cos(B.dir), s = Math.sin(B.dir), on = (u, v, y) => [B.x + u * c + (16.5 + v) * s, y, B.z + u * s - (16.5 + v) * c], ry = -B.dir;      // v metres in from the edge
    const block = (u, v, w, h, d, y, col, turn = 0) => { const p = on(u, v, y + h / 2); b.box(w, h, d, ...p, col, ry + turn); };
    b.surf(S.concrete); Q.forEach((p, i) => { const n = Q[(i + 1) % Q.length]; kit.quad(b, p, n, -7, Y, '#978c7c'); kit.quad(b, p, n, Y - 0.6, Y + 0.3, '#c9bca6'); }); kit.fan(b, Q, Y, '#b9ac98');
    b.surf(S.ground); for (let i = 0; i < 7; i++) block(-36 + i * 12 + R() * 3, 3 + R() * 6, 2.5 + R() * 4, 0.05, 1.6 + R() * 2, Y, '#8d8475');                                                 // patched concrete
    b.surf(S.paint); for (const u of [-8, -4.6]) { block(u, 9.4, 3, 2.7, 5.4, Y, '#f1f1ee'); block(u, 9.4, 3.1, 0.25, 5.6, Y + 2.7, '#dcdddb'); } b.surf(S.plain); block(4, 8, 2, 1.6, 4, Y + 0.3, '#e0b437', 0.5); block(4, 8, 1.8, 0.7, 1.8, Y + 1.8, '#2b3b44', 0.5); block(22, 9.5, 1.4, 1, 1.4, Y, '#2a62a4');
    for (const [x, z] of Sim.ROUTES.turist.dolphins) { b.surf(S.concrete).cyl(1.9, 2.1, 9, x, -0.5, z, '#857a6c', 14).surf(S.worn).box(3.6, 0.5, 3.6, x, 4.2, z, '#8f4a38').surf(S.plain).cyl(0.6, 0.45, 0.9, x, 4.9, z, '#26282a', 10); P.lamps.push({ p: [x, 7, z], c: '#ffd9a0', s: 5 }); }

    /* rubble: a bank of big pale stones from the edge of the quay down into the water. A rough slope lies underneath, so there are no gaps */
    const stones = [], slope = [], tint = [], shore = new THREE.Color(), DOWN = [[-0.8, Y - 0.5], [1.6, Y - 1.5], [4.2, 1], [6.6, -1.2], [9, -3.4]], inCruise = (x, z) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > z) !== (Q[j][1] > z) && x < (Q[j][0] - Q[i][0]) * (z - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) c = !c; return c; };
    for (const L of Sim.ROUTES.tug.rubble) L.forEach((q, i) => {
      if (!i) return; const o = L[i - 1], l = Math.hypot(q[0] - o[0], q[1] - o[1]), at = (t, w) => [o[0] + (q[0] - o[0]) * t + (o[2] + (q[2] - o[2]) * t) * w, o[1] + (q[1] - o[1]) * t + (o[3] + (q[3] - o[3]) * t) * w];
      for (let k = 0; k < 4; k++) { const [w0, y0] = DOWN[k], [w1, y1] = DOWN[k + 1], P = (t, w, y) => { const p = at(t, w); return [p[0], y, p[1]]; }, a = P(0, w0, y0), c = P(1, w0, y0), d = P(1, w1, y1), e = P(0, w1, y1); slope.push(...a, ...c, ...d, ...a, ...d, ...e); for (let n = 0; n < 6; n++) { shore.set(k > 1 ? '#57564c' : '#7d776a'); tint.push(shore.r, shore.g, shore.b); } }
      for (let d = 0; d < l; d += 1.9) for (let k = 0; k < 6; k++) { const w = 0.3 + k * 1.35 + R() * 0.7, [x, z] = at((d + R() * 1.7) / l, w), n = DOWN.findIndex(v => v[0] > w), u = DOWN[n - 1], v = DOWN[n], r = 0.95 + R() * 0.75; if ([[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].some(e => inCruise(x + e[0], z + e[1])) && k < 3) continue; stones.push([x, u[1] + (v[1] - u[1]) * (w - u[0]) / (v[0] - u[0]) + r * 0.15, z, r]); }
    });
    { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(slope, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, Mat.lit(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'rock')); m.receiveShadow = true; G.add(m); }
    { const m = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), Mat.lit(new THREE.MeshLambertMaterial({ color: '#fff' }), 'rock'), stones.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color(); stones.forEach(([x, y, z, k], i) => { m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), q.setFromEuler(E.set(R() * 6, R() * 6, R() * 6)), new THREE.Vector3(k * 1.25, k * 0.8, k))); m.setColorAt(i, C.set(y < 0.7 ? ['#5d5c50', '#66645a', '#4f5248'][Math.floor(R() * 3)] : ['#a59d8c', '#969184', '#b3aa98', '#858279'][Math.floor(R() * 4)])); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); G.add(m); }

    /* the coach park: slanted bays all along the mole. t metres south-west from its root, n metres in from the outer edge */
    const RM = 0.752, mole = (t, n) => [180 - 0.7313 * t + 0.682 * n, -368 + 0.682 * t + 0.7313 * n], bay = RM + 0.6, ux = Math.cos(bay), uz = -Math.sin(bay);
    b.surf(S.plain); for (let i = 0; i < 30; i++) { const p = mole(9 + i * 5.9, 11.5); for (const k of [-1.7, 1.7]) b.box(12, 0.05, 0.16, p[0] - uz * k, Y + 0.08, p[1] + ux * k, '#dcdad2', bay); for (const k of [-6, 6]) b.box(0.16, 0.05, 3.4, p[0] + ux * k, Y + 0.08, p[1] + uz * k, '#dcdad2', bay); }
    for (const [i, col] of [[1, '#f0f1ec'], [2, '#cfe3d6'], [6, '#c8332b'], [7, '#f0eee6'], [13, '#2b4a6b']]) { const p = mole(9 + i * 5.9, 11.5); b.surf(S.paint).box(11.6, 2.9, 2.5, p[0], Y + 1.95, p[1], col, bay).surf(S.plain).box(11.2, 1, 2.6, p[0], Y + 2.5, p[1], '#26343b', bay).box(11.3, 0.12, 1.8, p[0], Y + 3.45, p[1], '#dfe3e1', bay); for (const k of [-3.8, 3.6]) b.box(1, 0.95, 2.6, p[0] + ux * k, Y + 0.5, p[1] + uz * k, '#1d1f20', bay); }
    for (let i = 0; i < 5; i++) { const p = mole(8 + i * 36, 23); b.surf(S.steel).cyl(0.1, 0.16, 9, p[0], Y + 4.5, p[1], '#8b9294', 8); P.lamps.push({ p: [p[0], Y + 9.2, p[1]], c: '#ffe0b4', s: 7, r: 55, k: 0.9 }); }

    /* the terminal: long low hall of dark ribbed glass under a grey standing seam roof, stepped in three */
    const F = [0.7443, -0.6679], N = [0.6679, 0.7443], hallAt = (t, n) => [215.8 + F[0] * t + N[0] * n, -378.7 + F[1] * t + N[1] * n], rh = Math.atan2(-F[1], F[0]);
    for (const [t0, t1, n1, h, col] of [[0, 46, 33, 10, '#8b8a90'], [46, 82, 44, 10.8, '#918f96'], [82, 122, 46, 11.6, '#86858c']]) {
      const q = kit.wind([hallAt(t0, 0.5), hallAt(t1, 0.5), hallAt(t1, n1), hallAt(t0, n1)]), L = t1 - t0, mid = (t, n, y) => { const p = hallAt(t, n); return [p[0], y, p[1]]; }; b.surf(S.cladding); q.forEach((p, i) => kit.quad(b, p, q[(i + 1) % 4], Y - 1, Y + h, '#4b565b')); kit.fan(b, q, Y + h, col);
      b.surf(S.plain); for (let t = t0 + 1; t < t1; t += 2.4) b.box(0.3, h - 1, 0.35, ...mid(t, 0.2, Y + h / 2), '#8f999b', rh); if (!t0) for (let n = 2; n < n1; n += 2.4) b.box(0.35, h - 1, 0.3, ...mid(-0.2, n, Y + h / 2), '#8f999b', rh);
      for (let t = t0 + 4; t < t1; t += 4) b.box(0.12, 0.14, n1 - 1, ...mid(t, n1 / 2, Y + h + 0.08), '#77767c', rh); for (const n of [0.5, n1]) b.box(L + 0.6, 0.7, 0.7, ...mid((t0 + t1) / 2, n, Y + h), '#d5d5d3', rh); for (const t of [t0, t1]) b.box(0.7, 0.7, n1, ...mid(t, n1 / 2, Y + h), '#d5d5d3', rh);
      b.surf(S.steel); for (let i = 0; i < 4; i++) b.box(2, 1.4, 2, ...mid(t1 - 6 - i * 2.6, n1 - 8 - (i % 2) * 3, Y + h + 0.9), '#dfe0de', rh);
    }
    for (const t of [14, 60, 104]) { const p = hallAt(t, -2.5); P.lamps.push({ p: [p[0], Y + 5, p[1]], c: '#ffe2b0', s: 7, r: 55, k: 1 }); } { const p = hallAt(-7, 5); b.surf(S.paint).box(6, 2.7, 2.6, p[0], Y + 1.4, p[1], '#f1f1ee', rh + 1.57); const o = [211, -351]; b.box(2.5, 2.6, 12, o[0], Y + 1.35, o[1], '#c85a2a', -0.98); }

    /* broad concrete steps down to the water in the canal basin */
    { const a = [222, -347], e = [0.675, 0.738], w = [-0.738, 0.675], L = 116; b.surf(S.concrete); for (let k = 0; k < 6; k++) { const h = Y - 0.55 * (k + 1), f = 0.8 + k * 1.3; b.box(L, h + 5, 1.3, a[0] + e[0] * L / 2 + w[0] * f, (h - 5) / 2, a[1] + e[1] * L / 2 + w[1] * f, k % 2 ? '#aaa294' : '#bfb6a6', Math.atan2(-e[1], e[0])); } }
  }

  function build(P, b, G, kit, D) {
    /* barges along the quay of Dora I */
    for (const q of Sim.ROUTES.dora.barges) { barge(b.tie(Sim.craftAt(q.x, q.z)), q, q.c[0], q.c[1]); b.tie(); }
    turistkai(b, P, G, kit, D); light(b, P, ...Sim.ROUTES.turist.light);
  }
  window.Nyhavna = { build, cruise, jib };
})();
