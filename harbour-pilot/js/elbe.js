/* Harbour Pilot: Hamburg. Built from the outlines in hamburg.js (Overture Maps / OpenStreetMap), with the landmarks by hand.
 * x and z are metres from 53.535 N, 9.92 E, so everything stands where it really does. */
(function () {
  'use strict';
  const T = THREE, S = Mat.SURF, { Builder, rng } = Models, Y = 4;
  const X0 = -6900, Z0 = -2500, W = 12800, H = 6850;               // the mapped area
  const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

  // The north bank rises steeply to the old river terrace. This is the bank's z every 400 m.
  const BANK = [-2160, -2132, -1948, -1833, -1714, -1598, -1499, -1400, -1348, -1291, -1190, -1128, -1087, -1063, -1046, -1034, -988, -956, -979, -1030, -1000, -1000, -1010, -1116, -1205, -1178, -1121, -1000, -1100, -1100, -1250, -1321, -1400];
  function height(x, z) {
    const q = Math.max(0, Math.min(BANK.length - 1.001, (x - X0) / 400)), i = q | 0, d = BANK[i] + (BANK[i + 1] - BANK[i]) * (q - i) - z;
    const top = x < 1900 ? 25 : x < 3500 ? 25 - 9 * ss(1900, 2700, x) : 16 - 12 * ss(3300, 3750, x);
    return Y + (top - Y) * ss(70, 190, d) + (x < 2500 ? 5 * ss(300, 1100, d) : 0);
  }

  const wind = (P, sign = 1) => { let A = 0; P.forEach((p, i) => { const n = P[(i + 1) % P.length]; A += p[0] * n[1] - n[0] * p[1]; }); return A * sign < 0 ? P.reverse() : P; };   // walls face outwards

  const quad = (b, a, c, y0, y1, col, y2 = y1) => {
      const nx = c[1] - a[1], nz = a[0] - c[0], L = Math.hypot(nx, nz) || 1, k = new T.Color(col);
      b.p.push(a[0], y0, a[1], c[0], y2, c[1], c[0], y0, c[1], a[0], y0, a[1], a[0], y1, a[1], c[0], y2, c[1]);
      for (let i = 0; i < 6; i++) { b.n.push(nx / L, 0, nz / L); b.c.push(k.r, k.g, k.b); b.s.push(b.id); }
    };
  const fan = (b, P, y, col, f = p => y) => {                       // flat (or gently shaped) lid
      const v = P.map(p => new T.Vector2(p[0], p[1])), k = new T.Color(col);
      for (const t of T.ShapeUtils.triangulateShape(v, [])) for (const i of ((v[t[1]].x - v[t[0]].x) * (v[t[2]].y - v[t[0]].y) - (v[t[1]].y - v[t[0]].y) * (v[t[2]].x - v[t[0]].x) > 0 ? [t[0], t[2], t[1]] : t)) { b.p.push(P[i][0], f(P[i]), P[i][1]); b.n.push(0, 1, 0); b.c.push(k.r, k.g, k.b); b.s.push(b.id); }
    };

  function build(P, h) {
    const D = window.HAMBURG, dec = Sim.decode, G = P.group, lamps = P.lamps, R = rng(21), pick = a => a[Math.floor(R() * a.length)];
    const land = D.land.map(p => p.map((q, i) => wind(dec(q), i ? -1 : 1))), houses = D.buildings.map(s => { const c = s.split(','); return { h: c[0] / 2, kind: +c[1], P: wind(dec(c.slice(2).join(','))) }; }).filter(q => !(q.P[0][0] > 860 && q.P[0][0] < 1010 && q.P[0][1] > -955 && q.P[0][1] < -905));      // Dockland is built by hand below

    /* the ground, painted from the map: paving, green, roads, rails */
    const paint = (w, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * H / W); const g = c.getContext('2d', { willReadFrequently: w < 3000 }); g.scale(w / W, w / W); g.translate(-X0, -Z0); fn(g); return c; };
    const trace = (g, pts, close = true) => { pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); if (close) g.closePath(); };
    const area = (g, list, f) => { g.fillStyle = f; for (const p of list) { g.beginPath(); trace(g, p); g.fill(); } };
    const map = paint(4096, g => {
      g.fillStyle = '#7f8867'; g.fillRect(X0, Z0, W, H);
      for (let i = 0; i < 5000; i++) { g.fillStyle = pick(['#8a8f6c44', '#6d7f5444', '#9a937644', '#74806044']); g.beginPath(); g.ellipse(X0 + R() * W, Z0 + R() * H, 15 + R() * 60, 10 + R() * 40, R() * 3, 0, 7); g.fill(); }
      g.fillStyle = '#918f88'; g.fillRect(300, Z0, 6000, 1900); g.fillRect(3900, Z0, 2000, 3600);
      area(g, D.port.map(dec), '#8f8f8c'); area(g, D.green.map(dec), '#6f8752');
      for (const [k, c, w] of [['roads', '#c9c5b8', 3], ['roads', '#6b6c6b', 0]]) for (const s of D[k]) { const i = s.indexOf(','); g.strokeStyle = c; g.lineWidth = +s.slice(0, i) + w; g.beginPath(); trace(g, dec(s.slice(i + 1)), false); g.stroke(); }
      g.strokeStyle = '#6d5f52'; g.lineWidth = 3.4; for (const s of D.rails) { g.beginPath(); trace(g, dec(s), false); g.stroke(); }
    });
    const tex = new T.CanvasTexture(map); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const MW = 2133, mask = paint(MW, g => { g.fillStyle = '#000'; g.fillRect(X0, Z0, W, H); g.fillStyle = '#fff'; for (const p of land) { g.beginPath(); p.forEach(r => trace(g, r)); g.fill('evenodd'); } area(g, D.green.map(dec), '#ff0'); area(g, houses.map(q => q.P), '#000'); g.strokeStyle = '#888'; g.lineWidth = 9; for (const s of D.rails) { g.beginPath(); trace(g, dec(s), false); g.stroke(); } for (const s of D.roads) { g.beginPath(); trace(g, dec(s.slice(s.indexOf(',') + 1)), false); g.stroke(); } });
    const bits = mask.getContext('2d').getImageData(0, 0, MW, mask.height).data;
    const free = (x, z) => { const i = Math.floor((x - X0) * MW / W), j = Math.floor((z - Z0) * MW / W); return i >= 0 && j >= 0 && i < MW && j < mask.height && bits[(j * MW + i) * 4] > 240; };   // land with nothing on it

    const flat = Mat.lit(new T.MeshLambertMaterial({ map: tex, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }), S.concrete), hill = Mat.lit(new T.MeshLambertMaterial({ map: tex }), S.ground);
    const uvs = g => { const p = g.attributes.position, uv = []; for (let i = 0; i < p.count; i++) uv.push((p.getX(i) - X0) / W, 1 - (p.getZ(i) - Z0) / H); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); };
    const banks = new Builder().surf(S.concrete);
    for (const [out, ...holes] of land) {
      const v = P => P.map(([x, z]) => new T.Vector2(x, -z)), g = new T.ShapeGeometry(Object.assign(new T.Shape(v(out)), { holes: holes.map(q => new T.Path(v(q))) })).rotateX(-Math.PI / 2).translate(0, Y, 0);
      uvs(g); const m = new T.Mesh(g, flat); m.receiveShadow = true; G.add(m);
      for (const ring of [out, ...holes]) ring.forEach((a, i) => { const c = ring[(i + 1) % ring.length], quay = a[1] > -650 || a[0] > 1900; quad(banks, a, c, -7, Y, quay ? '#8f8b80' : '#a89a78'); if (quay) quad(banks, a, c, Y - 0.7, Y + 0.25, '#b9b4a4'); });
    }
    G.add(banks.mesh(false));
    {                                                                  // river terrace
      const nx = 214, nz = 30, g = new T.PlaneGeometry(10700, 1700, nx, nz).rotateX(-Math.PI / 2), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i) + X0 + 5350, q = Math.max(0, Math.min(BANK.length - 1.001, (x - X0) / 400)), k = q | 0, edge = BANK[k] + (BANK[k + 1] - BANK[k]) * (q - k) - 62, v = (p.getZ(i) + 850) / 1700, z = edge - (1 - v) ** 1.5 * (edge - Z0); p.setXYZ(i, x, height(x, z) + 0.03, z); }
      uvs(g); g.computeVertexNormals(); const m = new T.Mesh(g, hill); m.receiveShadow = true; G.add(m);
    }
    {                                                                  // country beyond the map
      const g = new T.PlaneGeometry(26000, 22000, 130, 110).rotateX(-Math.PI / 2).translate(0, 0, 900), p = g.attributes.position, col = [], c = new T.Color(), wood = new T.Color('#4b6645');
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), inside = x > X0 + 60 && x < X0 + W - 60 && z > Z0 + 60 && z < Z0 + H - 60, sea = x <= X0 + 60 && z > -2350 - (X0 - x) * 0.25 && z < -1250 + (X0 - x) * 0.1;
        const n = Math.sin(x * 0.0013 + 2) * Math.cos(z * 0.0011) + 0.5 * Math.sin(x * 0.004 + z * 0.003);
        let y = 3.4; if (z < Z0) y = height(Math.max(X0, Math.min(5800, x)), z) - 0.6 + ss(Z0, -6000, z) * 12 * (1 + n * 0.5); if (z > 4600) y = 3.4 + ss(5400, 8600, z) * 125 * (0.65 + 0.35 * n) * (1 - ss(2500, 6500, x));
        p.setY(i, inside || sea ? -9 : y); c.set('#7f8f62').lerp(wood, Math.min(1, ss(20, 60, y) + 0.4 * ss(0.3, 0.9, n))); if (x > 1500 && z < Z0) c.lerp(new T.Color('#9a9384'), 0.6); col.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); G.add(new T.Mesh(g, Mat.lit(new T.MeshLambertMaterial({ vertexColors: true }), S.ground)));
    }

    /* The map has no small sheds, tanks and back streets, so fill open ground: warehouses and tanks in the port, houses behind the waterfront */
    const RT = Sim.ROUTES, TERM = [[RT.waltershof.berth, -660, 700, 400], [RT.waltershof.pred, -560, 900, 330], [RT.koehlbrand.berth, -1150, 480, 330], [RT.tollerort.berth, -330, 330, 330], [RT.steinwerder.berth, -260, 260, 130]];
    const inTerm = (x, z) => TERM.some(([B, a, b, d]) => { const c = Math.cos(B.dir), s = Math.sin(B.dir), u = (x - B.x) * c + (z - B.z) * s, v = -(x - B.x) * s + (z - B.z) * c; return u > a - 45 && u < b + 45 && v < 20 && v > -d - 45; });
    const put = (x, z, w, d, a, gap) => {                              // is the plot open? then take it
      const c = Math.cos(a), s = Math.sin(a), at = (u, v) => [x + u * c - v * s, z + u * s + v * c], idx = p => (Math.floor((p[1] - Z0) * MW / W) * MW + Math.floor((p[0] - X0) * MW / W)) * 4, cells = [];
      for (let u = -w / 2 - gap; u <= w / 2 + gap; u += 5) for (let v = -d / 2 - gap; v <= d / 2 + gap; v += 5) { const i = idx(at(u, v)); if (!(bits[i] > 240 && bits[i + 2] > 240)) return null; if (Math.abs(u) <= w / 2 + 2 && Math.abs(v) <= d / 2 + 2) cells.push(i); }
      for (const i of cells) bits[i] = 0; return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(p => at(...p));
    };
    const mg = map.getContext('2d'), pave = (B, a, b, c, d, f) => { const cs = Math.cos(B.dir), sn = Math.sin(B.dir); mg.fillStyle = f; mg.beginPath(); trace(mg, [[a, c], [b, c], [b, d], [a, d]].map(([u, v]) => [B.x + u * cs - v * sn, B.z + u * sn + v * cs])); mg.fill(); };
    for (const [B, a, b, d] of TERM) pave(B, a - 25, b + 25, 0, -d - 30, '#8d8d8a');
    for (let i = 0, n = 0; i < 9000 && n < 330; i++) {
      const x = -1700 + R() * 5300, z = -560 + R() * 4000; if (!free(x, z) || inTerm(x, z)) continue;
      if (R() < 0.16) { const r = 9 + R() * 9, a = R() * 3; for (let k = 0; k < 6; k++) { const px = x + (k % 3 - 1) * r * 2.6, pz = z + ((k / 3 | 0) - 0.5) * r * 2.6; if (!inTerm(px, pz) && put(px, pz, r * 2, r * 2, a, 4)) { pave({ x: px, z: pz, dir: 0 }, -r * 1.35, r * 1.35, -r * 1.35, r * 1.35, '#98958c'); houses.push({ h: 10 + r * 0.5, kind: 3, P: Array.from({ length: 16 }, (_, j) => [px + Math.cos(j * 0.3927) * r, pz + Math.sin(j * 0.3927) * r]) }); n++; } } continue; }
      const a = [0.61, 1.62, 0.05, 1.2][Math.floor(R() * 4)], w = 45 + R() * 75, d = 24 + R() * 22, P = put(x, z, w, d, a, 9); if (P) { houses.push({ h: 8 + R() * 6, kind: 2, P }); n++; pave({ x, z, dir: a }, -w / 2 - 9, w / 2 + 9, -d / 2 - 14, d / 2 + 9, pick(['#8f8e89', '#868684', '#98958c'])); }
    }
    for (let i = 0, n = 0; i < 16000 && n < 2300; i++) {
      const x = -3600 + R() * 8900, q = (x - X0) / 400, k = q | 0, z = BANK[k] + (BANK[k + 1] - BANK[k]) * (q - k) - 110 - R() ** 1.4 * (x > 300 ? 1000 : 600); if (z < Z0 + 40) continue;
      const town = x > 300 ? 1 : 0, w = town ? 16 + R() * 34 : 11 + R() * 6, d = town ? 12 + R() * 4 : 9 + R() * 4, P = put(x, z, w, d, (Math.floor(x / 420) + Math.floor(z / 330)) * 0.7 + (R() < 0.5 ? 1.571 : 0), town ? 1 : 6); if (P) { houses.push({ h: town ? 13 + R() * 10 : 7 + R() * 3, kind: 1 - town, P }); n++; }
    }

    /* buildings, in tiles so that only the ones in view are drawn */
    const tiles = new Map(), city = ['#e9dcc4', '#efe6d6', '#d9c4a2', '#c98f6c', '#b9684c', '#d8d2c6', '#c7b594', '#e6cfae', '#a8583f'], brick = ['#8e4a38', '#9b5540', '#7d4335', '#a4604a'], shed = ['#b9bfc0', '#a9b7ba', '#c9c2b0', '#8fa0a8', '#b5a58c', '#d3d3cc', '#a86a50'], red = ['#a65a42', '#94503c', '#b26a4c', '#7f4a3c', '#6f6a66'];
    for (const q of houses) {
      let cx = 0, cz = 0, A = 0; q.P.forEach((p, i) => { const n = q.P[(i + 1) % q.P.length]; cx += p[0]; cz += p[1]; A += p[0] * n[1] - n[0] * p[1]; }); cx /= q.P.length; cz /= q.P.length; A = Math.abs(A / 2);
      const key = Math.floor(cx / 900) + ',' + Math.floor(cz / 900); let b = tiles.get(key); if (!b) tiles.set(key, b = new Builder());
      const g = cx < 3750 && cz < -800 ? height(cx, cz) : Y, grid = q.kind < 2 ? 3.2 : 1, y0 = Math.floor(g / grid) * grid, y1 = y0 + Math.max(grid, Math.round(q.h / grid) * grid), old = cx > 4000 && cz < -760 && cz > -1300;
      const col = q.kind === 3 ? pick(['#e6e2d6', '#d5d8d6', '#c9cfd0']) : q.kind === 2 ? pick(shed) : old || R() < 0.3 ? pick(brick) : cx < 300 && R() < 0.6 ? pick(['#f3eee2', '#efe6d6', '#e6d8bd']) : q.h > 38 ? pick(['#b7c2c8', '#a9b4b8', '#cfcabd']) : pick(city);
      b.surf([S.facade, S.facade, S.cladding, S.steel][q.kind]); q.P.forEach((p, i) => quad(b, p, q.P[(i + 1) % q.P.length], y0 - 9, y1, col));
      let turn = 0, convex = q.P.length < 9 && A < 1100; q.P.forEach((p, i) => { const n = q.P[(i + 1) % q.P.length], m = q.P[(i + 2) % q.P.length], c = Math.sign((n[0] - p[0]) * (m[1] - n[1]) - (n[1] - p[1]) * (m[0] - n[0])); if (turn && c && c !== turn) convex = false; turn = turn || c; });
      if (convex && q.kind < 2 && q.h < 32) {                          // hipped roof
        const rise = Math.min(6.5, Math.sqrt(A) * 0.24), f = 0.42, rc = pick(red), I = q.P.map(p => [cx + (p[0] - cx) * f, cz + (p[1] - cz) * f]), k = new T.Color(rc); b.surf(S.tiles);
        q.P.forEach((p, i) => { const j = (i + 1) % q.P.length, n = q.P[j], a = new T.Vector3(n[0] - p[0], 0, n[1] - p[1]), e = new T.Vector3(I[i][0] - p[0], rise, I[i][1] - p[1]), N = a.cross(e).normalize(); if (N.y < 0) N.negate(); for (const [v, y] of [[p, y1], [I[j], y1 + rise], [n, y1], [p, y1], [I[i], y1 + rise], [I[j], y1 + rise]]) { b.p.push(v[0], y, v[1]); b.n.push(N.x, N.y, N.z); b.c.push(k.r, k.g, k.b); b.s.push(b.id); } });
        fan(b, I, y1 + rise, rc);
      } else { b.surf(q.kind === 2 ? S.cladding : S.concrete); fan(b, q.P, y1, q.kind === 3 ? '#cfcfc8' : q.kind === 2 ? pick(['#9aa0a0', '#7f8788', '#b4b6b0', '#8a7f74']) : pick(['#8d8a84', '#a19c92', '#77746f', '#9a8274'])); if (q.kind < 2 && A > 500) b.surf(S.plain).box(5, 3, 4, cx, y1 + 1.4, cz, '#a9a69e', R()); }
    }
    for (const b of tiles.values()) G.add(b.mesh());

    /* trees on the slope and in the parks */
    {
      const list = [], greens = D.green.map(dec), M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), Sc = new T.Vector3();
      for (let i = 0; i < 9000 && list.length < 2100; i++) { const x = -4600 + R() * 8000, q = (x - X0) / 400, k = q | 0, z = BANK[k] + (BANK[k + 1] - BANK[k]) * (q - k) - 45 - R() ** 1.3 * (x < 1500 ? 330 : 130); if (free(x, z)) list.push([x, z]); }
      for (const g of greens) { const xs = g.map(p => p[0]), zs = g.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs), d = Math.max(...zs); if (a < -4600 || b > 4600) continue; for (let i = 0; i < Math.min(26, (b - a) * (d - c) / 1500); i++) { const x = a + R() * (b - a), z = c + R() * (d - c); let inn = false; g.forEach((p, m) => { const n = g[(m + g.length - 1) % g.length]; if ((p[1] > z) !== (n[1] > z) && x < (n[0] - p[0]) * (z - p[1]) / (n[1] - p[1]) + p[0]) inn = !inn; }); if (inn && free(x, z)) list.push([x, z]); } }
      const tm = new T.InstancedMesh(new T.IcosahedronGeometry(5.2, 1).scale(1, 1.15, 1).translate(0, 7.4, 0), Mat.lit(new T.MeshLambertMaterial({ color: '#fff' })), list.length), c1 = new T.Color('#4c6b3a'), c2 = new T.Color('#8a9a4a');
      list.forEach(([x, z], i) => { const s = 0.6 + R() * 0.8; tm.setMatrixAt(i, M.compose(V.set(x, (z < -800 && x < 3750 ? height(x, z) : Y) - 1, z), Q.setFromAxisAngle(V.clone().set(0, 1, 0), R() * 6), Sc.set(s, s * (0.85 + R() * 0.4), s))); tm.setColorAt(i, c1.clone().lerp(c2, R())); }); G.add(tm);
    }

    /* container terminals, laid out along their quay: x runs along it, z = 0 is the wall and -z is inland */
    P.cranes = [];
    const k0 = (row, r, m) => Math.max(0, Math.min(m - 1, row[r - 1] || 0, row[r + 1] || 0));   // boxes walled in on both sides are never seen
    const terminal = (id, { from, to, deep, first = 70, cranes, c1, fill = 1, blue }) => {
      const B = id.berth || id, g = new T.Group(), b = new Builder(), cs = Math.cos(B.dir), sn = Math.sin(B.dir), ox = B.x + sn * 16.5, oz = B.z - cs * 16.5, L = to - from, xc = (from + to) / 2; g.position.set(ox, 0, oz); g.rotation.y = -B.dir; G.add(g);
      const world = (x, z) => [ox + x * cs - z * sn, oz + x * sn + z * cs], ok = (x, z) => free(...world(x, z));
      b.box(L, 0.8, 1.3, xc, Y + 0.4, -0.7, '#e0b437'); for (let x = from + 5; x < to; x += 14) b.box(2.4, 4.6, 1.5, x, 1.6, 0.75, '#1d1f20'); for (let x = from + 9; x < to; x += 28) b.cyl(0.7, 0.5, 1.3, x, Y + 0.9, -3, '#2a2c2d', 8);
      for (const z of [-5, -31]) b.box(L, 0.14, 0.5, xc, Y + 0.09, z, '#54524c'); for (const z of [-46, -52, -58]) b.box(L, 0.12, 0.35, xc, Y + 0.08, z, '#ece7d6');
      const list = []; for (let z0 = -first, n = 0; z0 > -deep; z0 -= 36, n++) {
        for (let x = from + 14; x < to - 14; x += 13) { if ((x - from) % 230 < 18) continue; const row = Array.from({ length: 8 }, (_, r) => { const z = z0 - r * 2.8, m = Math.floor((R() * 3.4 + 0.7) * fill); return ok(x, z) && ok(x - 6, z) && ok(x + 6, z) ? m : 0; }); row.forEach((m, r) => { for (let k = k0(row, r, m); k < m; k++) list.push([x, Y + 1.35 + k * 2.6, z0 - r * 2.8, 1]); }); }
        for (let x = from + 90 + n * 47 % 130; x < to - 40; x += 290) if (ok(x, z0 - 10)) { const c = '#d9a62e'; for (const dx of [-6, 6]) { for (const dz of [-13, 13]) b.box(1, 20, 1, x + dx, Y + 10, z0 - 10 + dz, c); b.box(1.2, 1.6, 28, x + dx, Y + 20, z0 - 10, c); } b.box(12, 1.2, 3, x, Y + 21, z0 - 6, '#f3f1ea'); }
      }
      const yard = {}; for (const q of list) (yard[Math.floor(q[0] / 230)] ||= []).push(q);      // in blocks, so only the ones in view are drawn
      for (const k in yard) g.add(Models.containers(yard[k], 300 + P.cranes.length + +k));
      for (let x = from + 30; x < to; x += 47) { const z = -49 - (R() < 0.5 ? 6 : 0); b.box(3, 3, 2.5, x, Y + 1.9, z, '#f3f1ea').box(12.5, 0.6, 2.4, x + 8, Y + 1.2, z, '#3b3f40'); if (R() < 0.7) b.box(12.2, 2.6, 2.44, x + 8, Y + 2.9, z, pick(['#b5402c', '#1f5d8c', '#e0a72e', '#2f7f86'])); }
      g.add(b.mesh());
      for (const [x, busy] of cranes) { const m = Models.crane(c1); m.position.set(x, Y, -5); m.userData.busy = busy; if (!busy) m.userData.trolley.position.z = -14; g.add(m); P.cranes.push(m); const p = (dz, y) => { const w = world(x, dz); return [w[0], y, w[1]]; }; lamps.push({ p: p(-7, Y + 66), c: '#ff3b2a', s: 5, blink: 2.4, off: 0 }, { p: p(12, Y + 43), c: blue ? '#5aa2ff' : '#ffe9c0', s: 9 }, { p: p(-18, Y + 43), c: blue ? '#5aa2ff' : '#ffe9c0', s: 9 }); }
      const lb = new Builder().surf(S.steel); for (let x = from + 40; x < to; x += 105) { lb.cyl(0.35, 0.6, 27, x, Y + 13.5, -40, '#8b9294', 8).box(5, 0.8, 1.4, x, Y + 27, -40, '#5d6468'); const w = world(x, -39); lamps.push({ p: [w[0], Y + 27, w[1]], c: '#ffdca8', s: 13, r: 150, k: 1.5 }); } g.add(lb.mesh());
    };
    const bk = RT.waltershof.berth;
    terminal(bk, { from: -660, to: 700, deep: 400, c1: '#2c6f94', cranes: [[-380, 1], [-290, 1], [-70, 0], [0, 0], [70, 0], [290, 1], [380, 1], [560, 0]] });
    terminal(RT.waltershof.pred, { from: -560, to: 900, deep: 330, c1: '#c9ced0', cranes: [[-130, 1], [-40, 1], [210, 1], [310, 1], [520, 0]] });
    terminal(RT.koehlbrand.berth, { from: -1150, to: 480, deep: 330, c1: '#d8492c', cranes: [[-340, 1], [-260, 1], [-75, 0], [0, 0], [75, 0], [260, 1], [340, 1]] });
    terminal(RT.tollerort.berth, { from: -330, to: 330, deep: 330, c1: '#2f6b57', cranes: [[-310, 1], [-240, 1], [-70, 0], [10, 0], [90, 0]] });
    terminal(RT.steinwerder.berth, { from: -260, to: 260, deep: 130, first: 66, c1: '#8f979a', fill: 0.6, blue: 1, cranes: [[-90, 0], [40, 0]] });

    const liv = [{ hull: '#23507a', name: 'ATLAS LINES', funnel: '#23507a' }, { hull: '#2f6b57', name: 'EVERTIDE', funnel: '#2f6b57' }, { hull: '#6d2a35', name: 'SOLVEIG', funnel: '#6d2a35', load: 0.6 }, { hull: '#26343c', name: 'KORAL', funnel: '#d9a62e' }];
    for (const m of RT.waltershof.moored) { const s = Models.ship({ seed: m.seed, ...liv[m.livery] }); s.position.set(m.x, 0, m.z); s.rotation.y = -m.psi; G.add(Afloat.model(Sim.craftAt(m.x, m.z), s)); }

    bridge(P, G, lamps, land); landmarks(P, G, lamps, { quad, fan }); h.placeBuoys(P, RT.waltershof.buoys);

    /* street and quayside lamps */
    const sl = new Builder(); let n = 0;
    for (let x = -4300; x < 4200; x += 46) { const q = (x - X0) / 400, k = q | 0, z = BANK[k] + (BANK[k + 1] - BANK[k]) * (q - k) - 24; if (!free(x, z)) continue; sl.cyl(0.14, 0.2, 7, x, Y + 3.5, z, '#3b3f40', 5); lamps.push({ p: [x, Y + 7.2, z], c: '#ffcf8a', s: 5, ...(++n % 3 === 0 && x > 0 ? { r: 90, k: 0.9 } : {}) }); }
    for (let i = 0; i < 900; i++) { const x = 1700 + R() * 3700, z = -2100 + R() * 1500; if (free(x, z)) lamps.push({ p: [x, (x < 3750 && z < -800 ? height(x, z) : Y) + 7, z], c: pick(['#ffcf8a', '#ffd9a0', '#ffe6c0']), s: 5 }); }
    for (let i = 0; i < 500; i++) { const x = -4300 + R() * 6500, z = -1080 - R() * 800; if (free(x, z)) lamps.push({ p: [x, height(x, z) + 7, z], c: '#ffcf8a', s: 5 }); }
    for (let i = 0; i < 800; i++) { const x = -1500 + R() * 5600, z = -520 + R() * 3600; if (free(x, z)) lamps.push({ p: [x, Y + 14, z], c: '#ffd7a0', s: 7 }); }
    G.add(sl.mesh(false));
  }

  /* The Köhlbrand bridge: 53 m clear over the water, two 135 m pylons, 325 m between them */
  function bridge(P, G, lamps) {
    const b = new Builder().surf(S.concrete), LINE = [[204, 1690], [262, 1590], [222, 1649], [485, 1801], [620, 1572], [666, 1516], [716, 1473], [770, 1443], [825, 1423], [880, 1414], [931, 1413], [992, 1421], [1496, 1524], [1624, 1561], [1692, 1585], [2973, 2075], [3060, 2108]].slice(3);
    const len = [0]; for (let i = 1; i < LINE.length; i++) len.push(len[i - 1] + Math.hypot(LINE[i][0] - LINE[i - 1][0], LINE[i][1] - LINE[i - 1][1]));
    const at = d => { let i = 1; while (i < len.length - 1 && len[i] < d) i++; const k = (d - len[i - 1]) / (len[i] - len[i - 1]), A = LINE[i - 1], B = LINE[i], L = len[i] - len[i - 1]; return { x: A[0] + (B[0] - A[0]) * k, z: A[1] + (B[1] - A[1]) * k, tx: (B[0] - A[0]) / L, tz: (B[1] - A[1]) / L }; };
    let mid = 0, best = 1e9; for (let d = 0; d < len[len.length - 1]; d += 2) { const q = at(d), e = Math.abs(q.x - 1230) + (q.x < 1000 ? 900 : 0); if (e < best) { best = e; mid = d; } }
    const end = len[len.length - 1], deck = d => 5 + 53 * (d < mid ? ss(0, mid - 170, d) * 0.35 + 0.65 * Math.max(0, Math.min(1, d / (mid - 150))) : Math.max(0, Math.min(1, (end - d) / (end - mid - 150))) ** 1.05);
    const grey = '#b9bdb9';
    for (let d = 0; d < end; d += 12) {
      const A = at(d), B = at(Math.min(end, d + 12)), ya = deck(d), yb = deck(Math.min(end, d + 12)), L = Math.hypot(B.x - A.x, B.z - A.z), ry = Math.atan2(-(B.z - A.z), B.x - A.x), x = (A.x + B.x) / 2, z = (A.z + B.z) / 2, y = (ya + yb) / 2, tilt = Math.atan2(yb - ya, L);
      const part = (w, h, D, oy, oz, c) => { const g = new T.BoxGeometry(w, h, D).translate(0, oy, oz).applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(0, ry, tilt, 'YZX'))); b.add(g, c, x, y, z); };
      part(L + 0.8, 1, 17.5, -0.5, 0, grey); part(L + 0.8, 2.6, 9, -2.2, 0, '#a5aaa6'); part(L + 0.8, 0.12, 14.5, 0.06, 0, '#5d5f60'); for (const s of [-1, 1]) part(L + 0.8, 1, 0.3, 0.5, s * 8.6, '#d8dad4');
      if (Math.abs(d - mid) > 210 && d % 72 === 0 && y > 9) { b.box(3.2, y - 3, 6.5, A.x, (y - 3) / 2, A.z, '#a9a79e', ry); }
    }
    for (const s of [-1, 1]) {
      const q = at(mid + s * 162), nx = -q.tz, nz = q.tx, dy = deck(mid + s * 162), leg = (o, y) => [q.x + nx * o, y, q.z + nz * o], c = '#c3c8c5';
      for (const o of [-1, 1]) {
        b.surf(S.concrete).beam(leg(o * 9, 0), leg(o * 11.5, dy), 4.4, '#aaa79d').surf(S.steel).beam(leg(o * 11.5, dy), leg(o * 1.6, 104), 3, c);
        for (let k = 1; k <= 11; k++) for (const e of [-1, 1]) { const d = mid + s * 162 + e * k * 14, r = at(d); b.surf(S.plain).beam(leg(o * 1.2, 82 + k * 3.8), [r.x - r.tz * o * 8.4, deck(d) + 0.6, r.z + r.tx * o * 8.4], 0.24, '#d5d8d3'); }
      }
      b.surf(S.steel).beam(leg(0, 100), leg(0, 135), 3.6, c).beam(leg(-11, dy - 3), leg(11, dy - 3), 3, c); lamps.push({ p: leg(0, 136.5), c: '#ff3b2a', s: 9, blink: 2.4, off: 0.4, day: 1 });
    }
    for (let d = 0; d < end; d += 36) { const q = at(d); lamps.push({ p: [q.x, deck(d) + 7, q.z], c: '#ffd9a0', s: 6 }); b.surf(S.plain).box(0.2, 7, 0.2, q.x, deck(d) + 3.5, q.z, '#7a807d'); }
    G.add(b.mesh());
  }

  function landmarks(P, G, lamps, { quad, fan }) {
    const b = new Builder(), copper = '#5f9c86', ry = a => -a;
    const box = (o, w, h, d, x, y, z, c) => o.box(w, h, d, x, y, z, c);

    /* Elbphilharmonie: brick warehouse with a glass wave on top */
    {
      const O = wind([[4292, -737], [4184, -728], [4186, -707], [4298, -654]]), pts = [];
      O.forEach((a, i) => { const c = O[(i + 1) % 4], n = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 6)); for (let k = 0; k < n; k++) pts.push([a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n]); });
      const west = p => (4298 - p[0]) / 114, roofY = p => 78 + 27 * west(p) ** 1.6 + 5.5 * Math.abs(Math.sin(west(p) * 9.4 + 0.4)) + 2 * Math.sin((p[1] + 700) * 0.12);
      b.surf(S.facade); pts.forEach((p, i) => { const n = pts[(i + 1) % pts.length]; quad(b, p, n, 0, 38, '#8a4534'); quad(b, p, n, 40.5, roofY(p), '#b4c9d6', roofY(n)); });
      b.surf(S.plain); pts.forEach((p, i) => quad(b, p, pts[(i + 1) % pts.length], 38, 40.5, '#e9e4d6')); fan(b, pts, 0, '#f2f3f1', p => roofY(p) - 0.4);
      for (let i = 0; i < 9; i++) lamps.push({ p: [4190 + i * 12, 42, -722 + i * 2], c: '#ffe0b0', s: 8 });
    }
    /* churches: [x, z, tower height, base width, colour of tower, colour of spire, squat] */
    const spire = (x, z, H, w, c, s, k = 0.52) => { b.surf(S.plaster).box(w, H * k, w, x, Y + H * k / 2, z, c).surf(S.plain); for (const o of [-1, 1]) b.box(w * 0.2, 6, w + 0.3, x + o * w * 0.22, Y + H * k * 0.8, z, '#33424a').box(w + 0.3, 6, w * 0.2, x, Y + H * k * 0.8, z + o * w * 0.22, '#33424a'); b.surf(S.tiles).cyl(0.2, w * 0.66, H * (1 - k), x, Y + H * k + H * (1 - k) / 2, z, s, 8); };
    spire(5068, -1706, 132, 13, '#8e4a38', copper); spire(5330, -1708, 125, 12, '#8e4a38', copper); spire(4895, -1222, 115, 12, '#9b5540', copper, 0.45); spire(4676, -1389, 147, 12, '#3c3a37', '#35332f', 0.5); spire(1223, -1580, 60, 9, '#8e4a38', copper); spire(2004, -1494, 62, 9, '#e6dcc6', copper);
    {                                                                 // St Michaelis, the "Michel"
      const x = 3866, z = -1506, a = -0.41, g = height(x, z); b.surf(S.plaster).box(52, 24, 44, 3904, g + 12, -1491, '#a5553f', a).surf(S.tiles).cyl(8, 34, 15, 3904, g + 31.5, -1491, '#5f8f7e', 8);
      b.surf(S.plaster).box(17, 66, 17, x, g + 33, z, '#a5553f', a).box(18.5, 1.6, 18.5, x, g + 66, z, '#e4dac2', a).surf(S.plain); for (let i = 0; i < 4; i++) { const t = a + i * Math.PI / 2; b.add(new T.CylinderGeometry(4, 4, 0.5, 24).rotateX(Math.PI / 2), '#f3ead0', x + Math.sin(t) * 8.7, g + 58, z + Math.cos(t) * 8.7, 0, t).box(0.5, 3.4, 0.3, x + Math.sin(t) * 9.1, g + 59.4, z + Math.cos(t) * 9.1, '#2a2a28', t); }
      b.surf(S.steel).cyl(7, 7.6, 5, x, g + 69, z, copper, 20); for (let i = 0; i < 10; i++) { const t = i * 0.628; b.cyl(0.8, 0.8, 16, x + Math.cos(t) * 6, g + 79, z + Math.sin(t) * 6, '#6fa893', 8); }
      b.cyl(3.4, 3.4, 16, x, g + 79, z, '#33564c', 12).cyl(7.2, 7.2, 1.4, x, g + 87.6, z, copper, 20).add(new T.SphereGeometry(6.6, 20, 10, 0, 6.2832, 0, 1.571), copper, x, g + 88, z).cyl(2.4, 2.8, 7, x, g + 97, z, copper, 12).cyl(0.1, 2.6, 13, x, g + 107, z, copper, 10).add(new T.SphereGeometry(0.9, 10, 8), '#e2b33c', x, g + 114, z);
      lamps.push({ p: [x, g + 60, z + 14], c: '#ffe0a8', s: 12 }, { p: [x, g + 90, z + 9], c: '#ffe0a8', s: 10 });
    }
    b.surf(S.concrete).cyl(3.4, 6, 125, 3693, 84, -3130, '#c9c8c2', 20).cyl(20, 13, 6, 3693, 148, -3130, '#d8d7d1', 28).cyl(20, 20, 3, 3693, 152.5, -3130, '#8a9398', 28).cyl(12, 16, 5, 3693, 172, -3130, '#d8d7d1', 28).cyl(2.6, 3.4, 60, 3693, 177, -3130, '#c9c8c2', 14).surf(S.plain); for (let i = 0; i < 8; i++) b.cyl(1.5 - i * 0.14, 1.6 - i * 0.14, 11, 3693, 212 + i * 11, -3130, i % 2 ? '#f1efe7' : '#d23a2e', 10);   // television tower
    lamps.push({ p: [3693, 298, -3130], c: '#ff3b2a', s: 16, blink: 2.4, off: 0, day: 1 }, { p: [3693, 154, -3108], c: '#ffe0b0', s: 14 });

    /* Landungsbrücken: long sandstone hall with domes and the tide tower */
    {
      const a = 0.083, at = (d, o) => [3210 + Math.cos(a) * d - Math.sin(a) * o, -1187 + Math.sin(a) * d + Math.cos(a) * o], put = (d, o, w, h, D, y, c) => { const p = at(d, o); b.box(w, h, D, p[0], Y + y, p[1], c, -a); };
      b.surf(S.facade); put(0, 0, 205, 12.8, 20, 6.4, '#c2b190'); b.surf(S.tiles); put(0, 0, 206, 2.2, 21, 13.6, copper); b.surf(S.plain); for (let d = -96; d <= 96; d += 8) put(d, 10.1, 4.4, 7, 0.4, 4, '#3a3f3c');
      for (const d of [-88, 0, 72]) { const p = at(d, 0); b.surf(S.plaster).box(22, 20, 23, p[0], Y + 10, p[1], '#c9b998', -a).surf(S.steel).add(new T.SphereGeometry(11, 20, 10, 0, 6.2832, 0, 1.571), copper, p[0], Y + 20, p[1]).cyl(1.4, 1.8, 5, p[0], Y + 32, p[1], copper, 10); }
      const p = at(97, 0); b.surf(S.plaster).box(9, 34, 9, p[0], Y + 17, p[1], '#c2b190', -a).surf(S.steel).cyl(3, 6.5, 8, p[0], Y + 38, p[1], copper, 8).surf(S.plain).box(5, 5, 9.4, p[0], Y + 29, p[1], '#f3ead0', -a);
      for (let d = -100; d <= 100; d += 25) { const q = at(d, 16); lamps.push({ p: [q[0], Y + 6, q[1]], c: '#ffd59a', s: 7, ...(d % 50 === 0 ? { r: 80, k: 1 } : {}) }); }
    }
    /* pontoons and piers from the map */
    for (const s of window.HAMBURG.piers) { const Q = wind(Sim.decode(s)); b.surf(S.concrete); Q.forEach((p, i) => quad(b, p, Q[(i + 1) % Q.length], -1, 2, '#6d6a62')); fan(b, Q, 2, '#a8a498'); }

    /* theatre tent, Dockland's leaning glass prow, fish auction hall is in the map data */
    b.surf(S.steel).cyl(39, 41, 9, 3526, Y + 4.5, -548, '#e8c12c', 36).add(new T.SphereGeometry(40, 36, 10, 0, 6.2832, 0, 1.571).scale(1, 0.42, 1), '#f0c72e', 3526, Y + 9, -548).surf(S.plain); for (let i = 0; i < 8; i++) { const t = i * 0.785; b.beam([3526 + Math.cos(t) * 44, Y, -548 + Math.sin(t) * 44], [3526 + Math.cos(t) * 12, Y + 32, -548 + Math.sin(t) * 12], 0.9, '#f4f1e6'); }
    for (let f = 0; f < 6; f++) { b.surf(S.facade).box(86, 3.3, 20, 925 + f * 7.6, Y + 1.7 + f * 4, -929, '#a9c0cc').surf(S.plain).box(88, 0.6, 21, 925 + f * 7.6, Y + 3.7 + f * 4, -929, '#f1f2ee'); }

    /* floating docks */
    for (const Q of [[[2607, -51], [2755, 40], [2773, 11], [2625, -81]], [[2419, -184], [2594, -76], [2615, -110], [2440, -218]], [[2474, -811], [2318, -763], [2327, -734], [2482, -782]], [[2404, -497], [2207, -531], [2200, -490], [2397, -456]], [[2504, -898], [2198, -807], [2217, -744], [2523, -835]], [[3525, -94], [3609, 55], [3642, 36], [3558, -112]], [[3559, -123], [3620, -15], [3649, -31], [3588, -139]]]) {
      const cx = Q.reduce((t, p) => t + p[0], 0) / 4, cz = Q.reduce((t, p) => t + p[1], 0) / 4, ex = Q[1][0] - Q[0][0], ez = Q[1][1] - Q[0][1], L = Math.hypot(ex, ez), w = Math.hypot(Q[2][0] - Q[1][0], Q[2][1] - Q[1][1]), a = -Math.atan2(ez, ex), nx = -ez / L, nz = ex / L, H = w > 50 ? 24 : 17;
      b.surf(S.steel).box(L, 5, w, cx, 0.5, cz, '#6a6f70', a); for (const s of [-1, 1]) { const x = cx + nx * s * (w / 2 - 2.4), z = cz + nz * s * (w / 2 - 2.4); b.surf(S.steel).box(L, H, 4.8, x, H / 2 + 1, z, '#8d5b45', a).box(L, 2.2, 5, x, H + 1.4, z, '#d8d5ca', a).surf(S.plain); for (const k of [-0.3, 0.32]) { const kx = x + ex * k, kz = z + ez * k; b.box(3, 16, 3, kx, H + 10, kz, '#d9a62e', a).beam([kx, H + 17, kz], [kx - nx * s * 26, H + 27, kz - nz * s * 26], 1, '#d9a62e'); } lamps.push({ p: [x, H + 20, z], c: '#ffe2b0', s: 9 }); }
    }
    G.add(b.mesh());

    /* museum ships */
    const hull = (o, L, B, y0, h, c) => { const s = new T.Shape(); s.moveTo(-B * 0.36, -L / 2); s.lineTo(B * 0.36, -L / 2); s.quadraticCurveTo(B / 2, -L * 0.4, B / 2, -L * 0.3); s.lineTo(B / 2, L * 0.22); s.quadraticCurveTo(B * 0.42, L * 0.4, 0, L / 2); s.quadraticCurveTo(-B * 0.42, L * 0.4, -B / 2, L * 0.22); s.lineTo(-B / 2, -L * 0.3); s.quadraticCurveTo(-B / 2, -L * 0.4, -B * 0.36, -L / 2); o.add(new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), c, 0, y0, 0); };
    const cap = new Builder().surf(S.steel); hull(cap, 159, 21, -1, 3, '#b3342a'); hull(cap, 159.4, 21.2, 2, 7.6, '#f2f1ea');
    cap.box(17, 9, 24, 0, 14, 12, '#f7f5ee').box(14, 4, 14, 0, 20.5, 9, '#f7f5ee').box(14.3, 1.6, 14.3, 0, 20.8, 9, '#24363e').cyl(2.4, 3, 9, 0, 25, 20, '#c8332b', 16).surf(S.plain); for (const z of [-50, -26, 40, 60]) { for (const s of [-1, 1]) cap.cyl(0.4, 0.6, 20, s * 4, 19, z, '#e9d9a8', 8).beam([s * 4, 12, z], [s * 6, 24, z - 15], 0.4, '#e9d9a8'); cap.box(9, 0.6, 0.6, 0, 28, z, '#e9d9a8'); }
    let m = cap.mesh(); m.position.set(3721, 0, -911); m.rotation.y = -(Math.PI / 2 + 0.5); G.add(m);
    const rr = new Builder().surf(S.steel); hull(rr, 80, 12, -1, 2.4, '#a8322a'); hull(rr, 80.3, 12.2, 1.4, 5, '#2f7d5a'); hull(rr, 80, 12, 6.4, 0.5, '#f2f1ea'); rr.beam([0, 7, -38], [0, 12, -56], 0.6, '#c9a45c').surf(S.plain);
    for (const [z, H] of [[-20, 42], [4, 45], [26, 38]]) { rr.cyl(0.25, 0.6, H, 0, 6 + H / 2, z, '#c9a45c', 8); if (z < 20) for (let k = 0; k < 5; k++) rr.box(22 - k * 3, 0.35, 0.35, 0, 15 + k * 7, z - 0.6, '#c9a45c'); for (const s of [-1, 1]) rr.beam([s * 5.6, 7, z + 2], [0, 6 + H * 0.85, z], 0.12, '#2a2a28'); }
    m = rr.mesh(); m.position.set(3503, 0, -1066); m.rotation.y = -(Math.PI / 2 + 0.43); G.add(m);

    /* wind turbines south of the port */
    const t = new Builder(); [[-1250, 1650], [-700, 2300], [250, 2350], [2500, 2500], [1750, 2700], [3300, 2900]].forEach(([x, z], i) => { t.cyl(1.4, 2.6, 110, x, 57, z, '#f3f1ea', 10); for (let k = 0; k < 3; k++) { const a = k * 2.094 + i; t.beam([x, 112, z - 3], [x + Math.sin(a) * 52, 112 + Math.cos(a) * 52, z - 3], 1.7, '#f3f1ea'); } lamps.push({ p: [x, 114, z], c: '#ff3b2a', s: 7, blink: 2.4, off: 0 }); }); G.add(t.mesh(false));
  }
  window.Elbe = { build, height, kit: { wind, quad, fan } };
})();
