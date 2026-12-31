/* Trondheim port: Munkholmen, the fortress islet off Trondheim, modelled from photographs on the outlines in the map data.
 * x and z are metres as in trondheim.js, y is up from the water. */
(function () {
  'use strict';
  const T = THREE, S = Mat.SURF, { Builder, rng } = Models, PI = Math.PI;
  const WALL = [[-643, -1619], [-650, -1591], [-642, -1525], [-626, -1507], [-590, -1495], [-525, -1546], [-552, -1607], [-588, -1618], [-623, -1629]];      // the ring wall
  const C = [-592, -1562], TOP = 9.2, TW = [-615.7, -1576.7];                                                                                        // middle, top of wall, tower
  const PIER = [-521.7, -1556.5], PD = [0.927, -0.374], pier = (s, o) => [PIER[0] + PD[0] * s - PD[1] * o, PIER[1] + PD[1] * s + PD[0] * o];             // along the gangway, and south of it
  const QUAY = [[-561, -1517], [-550, -1503], [-524, -1512], [-512, -1530], [-512.5, -1553], [-515, -1563], [-524, -1562], [-525, -1546]];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  /** Distance to the edge of a polygon, positive inside. */
  function edge(p, x, z) { let d = 1e9, inn = false; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length], ex = c[0] - a[0], ez = c[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez), 0, 1); d = Math.min(d, Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z)); if ((a[1] > z) !== (c[1] > z) && x < ex * (z - a[1]) / ez + a[0]) inn = !inn; } return inn ? d : -d; }
  /** Height of the grass inside the wall: a bank behind the wall, and the mound the tower stands on. */
  function height(x, z) { const d = edge(WALL, x, z), r = Math.hypot(x - TW[0], z - TW[1]); return TOP + 0.95 * ss(0.4, 3.4, d) - 0.55 * ss(5, 9, d) + 1.7 * (1 - ss(24, 40, r)) * ss(4, 12, d) + 0.12 * Math.sin(x * 0.31) * Math.cos(z * 0.27); }

  /* ---- textures, drawn once ---- */
  const canvas = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
  const texture = (c, colour = true) => { const t = new T.CanvasTexture(c); if (colour) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; };
  const mix = (R, list, k = 0.16) => { const c = new T.Color(list[Math.floor(R() * list.length)]); return '#' + c.multiplyScalar(1 - k + R() * 2 * k).getHexString(); };
  /** Rubble masonry: uneven courses of odd stones in pale mortar. */
  const rubble = R => canvas(1024, 1024, (g, W, H) => {
    g.fillStyle = '#948d7c'; g.fillRect(0, 0, W, H); const cols = ['#a3a098', '#b8b3a6', '#8f8e8a', '#c9c3b4', '#a89c88', '#85847f', '#b5a285', '#d9d5ca', '#9a968d', '#a48f7a', '#aeb0ac', '#97a09c'];
    for (let y = 0; y < H;) { const h = Math.min(H - y, 20 + R() * 38), last = H - y - h < 20 ? H - y : h; for (let x = -20 * R(); x < W;) { const w = 22 + R() ** 1.8 * 120, n = R() < 0.28 && last > 44 ? 2 : 1; for (let k = 0; k < n; k++) { const x0 = x + 2.5, y0 = y + k * last / n + 2.5, a = w - 5, b = last / n - 5, j = () => (R() - 0.5) * 13; for (const ox of [0, -W]) { if (x0 + a + ox < 0 || x0 + ox > W) continue; } const P = [[x0 + 6 + j(), y0 + j() * 0.8], [x0 + a * 0.5, y0 + j() * 0.5], [x0 + a - 5 + j(), y0 + 2], [x0 + a, y0 + b * 0.5], [x0 + a - 4 + j(), y0 + b], [x0 + a * 0.4, y0 + b + j() * 0.8], [x0 + 5, y0 + b - 2], [x0, y0 + b * 0.5]], c = mix(R, cols, 0.2); for (const ox of [0, -W, W]) { const path = o => { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] + ox + o, p[1] + o)); g.closePath(); }; path(2.5); g.fillStyle = 'rgba(40,36,28,.42)'; g.fill(); path(0); g.fillStyle = c; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,250,235,.16)'; g.stroke(); } } x += w; } y += last; }
    for (let i = 0; i < 5200; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,250,235,.13)' : 'rgba(20,16,10,.17)'; const s = 1 + R() * 5; g.fillRect(R() * W, R() * H, s, s * 0.7); }
    for (let i = 0; i < 16; i++) { const x = R() * W, y = R() * H, l = 90 + R() * 260, w = 14 + R() * 46, q = g.createLinearGradient(0, y, 0, y + l), c = R() < 0.4 ? '150,82,36' : '42,40,34'; q.addColorStop(0, `rgba(${c},.3)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x, y, w, l); }
  });
  const pantiles = R => canvas(512, 512, (g, W) => {                          // 16 by 10 tiles
    g.fillStyle = '#5b2a1b'; g.fillRect(0, 0, W, W); const cols = ['#b4532f', '#a84a2b', '#c0623a', '#9a4229', '#b85a38', '#8d3e2a', '#c77148'];
    for (let r = 0; r < 10; r++) for (let c = 0; c < 16; c++) { const x = c * 32, y = r * 51.2, q = g.createLinearGradient(x, 0, x + 32, 0), k = mix(R, cols, 0.12), o = (R() - 0.5) * 3; q.addColorStop(0, '#3a190f'); q.addColorStop(0.2, k); q.addColorStop(0.55, mix(R, ['#d98a5e', '#cc7a50'], 0.08)); q.addColorStop(0.8, k); q.addColorStop(1, '#4a2013'); g.fillStyle = q; g.fillRect(x, y + o, 32, 48); g.fillStyle = 'rgba(25,8,4,.6)'; g.fillRect(x, y + 47 + o, 32, 5); if (R() < 0.12) { g.fillStyle = 'rgba(120,125,95,.4)'; g.fillRect(x + 4, y + R() * 30, 12 + R() * 14, 10); } }
  });
  const sheet = R => canvas(256, 512, (g, W, H) => {                            // dark roofing with standing seams, one strip wide
    g.fillStyle = '#575654'; g.fillRect(0, 0, W, H); for (let i = 0; i < 90; i++) { const x = R() * W, w = 3 + R() * 26; g.fillStyle = R() < 0.5 ? 'rgba(20,18,18,.05)' : 'rgba(215,205,195,.035)'; g.fillRect(x, 0, w, H); } for (const y of [0.21, 0.55, 0.83]) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y * H, W, 3); } g.fillStyle = 'rgba(12,12,14,.5)'; g.fillRect(0, 0, 9, H); g.fillStyle = 'rgba(210,205,200,.2)'; g.fillRect(9, 0, 5, H);
  });
  const boards = R => canvas(256, 128, (g, W, H) => { for (let x = 0; x < W; x += 16) { g.fillStyle = mix(R, ['#2b2826', '#35302c', '#24221f'], 0.2); g.fillRect(x, 0, 16, H); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, 0, 3, H); g.fillStyle = 'rgba(200,190,170,.10)'; g.fillRect(x + 4, 0, 2, H); } });
  const planks = R => canvas(256, 256, (g, W, H) => { for (let y = 0; y < H; y += 16) { g.fillStyle = mix(R, ['#8d7a62', '#9c8a70', '#7c6a55', '#a49680'], 0.12); g.fillRect(0, y, W, 16); g.fillStyle = 'rgba(20,12,6,.6)'; g.fillRect(0, y, W, 2.5); for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(40,26,14,.16)'; g.fillRect(R() * W, y + 3 + R() * 11, 30 + R() * 90, 1.2); } } });
  /** A spray of leaves, as colour and as mask; `blade` draws long grass instead. */
  function spray(R, cols, blade) {
    const shapes = []; if (blade) for (let i = 0; i < 95; i++) shapes.push([14 + R() * 228, 90 + R() * 165, (R() - 0.5) * 80, R()]); else for (let i = 0; i < 460; i++) { const a = R() * 6.283, r = 116 * Math.sqrt(R()) * (0.72 + 0.28 * Math.cos(a * 5 + 1)); shapes.push([128 + Math.cos(a) * r, 128 + Math.sin(a) * r, R() * 6.283, 5 + R() * 6]); }
    const draw = (g, fill, C0) => { if (blade) { g.lineCap = 'round'; for (const [x, h, lean, k] of shapes) { g.strokeStyle = fill(k); g.lineWidth = 2.6 + k * 2.4; g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + lean * 0.15, 256 - h * 0.6, x + lean, 256 - h); g.stroke(); if (k > 0.45) { g.lineWidth = 6; g.beginPath(); g.moveTo(x + lean * 0.8, 256 - h * 0.86); g.lineTo(x + lean, 256 - h); g.stroke(); } } } else for (const [x, y, a, s] of shapes) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = fill((s - 5) / 6); g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * 0.85, s, 0); g.quadraticCurveTo(0, s * 0.85, -s, 0); g.fill(); if (C0) { g.strokeStyle = 'rgba(20,30,8,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke(); } g.restore(); } };
    return { map: texture(canvas(256, 256, g => { g.fillStyle = cols[0]; g.fillRect(0, 0, 256, 256); draw(g, () => mix(R, cols, 0.2), true); })), alphaMap: texture(canvas(256, 256, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); draw(g, () => '#fff'); }), false) };
  }
  const PATHS = [[[-567, -1588], [-576, -1584], [-582, -1579], [-579, -1570], [-578, -1561], [-579, -1550], [-583, -1540], [-577, -1533], [-558, -1540], [-551, -1534]], [[-582, -1579], [-588, -1575], [-595, -1569]], [[-583, -1540], [-600, -1545], [-616, -1547], [-626, -1552]], [[-570, -1590], [-575, -1598], [-590, -1604], [-600, -1608]]];
  /** The lawns, 150 m square: mown grass with clover, dry spots and worn paths, long yellow grass along the wall. */
  const lawn = R => canvas(3072, 3072, (g, W) => {
    const k = W / 150; g.fillStyle = '#707f48'; g.fillRect(0, 0, W, W);
    const dab = (n, cols, r0, r1, a) => { g.globalAlpha = a; for (let i = 0; i < n; i++) { const x = R() * W, y = R() * W, r = r0 + R() * R() * r1; g.fillStyle = cols[Math.floor(R() * cols.length)]; g.beginPath(); g.ellipse(x, y, r, r * (0.4 + R() * 0.6), R() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; };
    dab(260, ['#828f52', '#61733e', '#949660', '#5b6c3a', '#a09c66'], 40, 150, 0.16); dab(1500, ['#8b9857', '#5e703b', '#a3a068', '#556636'], 8, 40, 0.2);
    g.setTransform(k, 0, 0, k, -(C[0] - 75) * k, -(C[1] - 75) * k); const trace = p => { g.beginPath(); p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1])); };
    g.lineJoin = g.lineCap = 'round'; const ring = WALL.concat([WALL[0]]); for (const [w, c, a] of [[13, '#8c9148', 0.3], [9, '#a8984e', 0.5], [6.4, '#bda25a', 0.6], [3, '#a98b48', 0.5]]) { g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = w; trace(ring); g.stroke(); }
    for (const [w, c, a] of [[3.6, '#8f8f58', 0.5], [2.4, '#b0a689', 0.9], [1.7, '#c1b89f', 0.8]]) { g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = w; for (const p of PATHS) { trace(p); g.stroke(); } }
    g.globalAlpha = 0.8; g.fillStyle = '#b8ae94'; for (const p of [[[-580, -1577], [-558, -1549], [-565, -1543], [-586, -1572]], [[-600, -1562], [-590, -1570], [-590, -1582], [-582, -1578], [-586, -1562], [-597, -1552]]]) { trace(p); g.fill(); }
    g.globalAlpha = 0.95; g.fillStyle = '#77766d'; for (const [x, z, s] of [[-598, -1536, 3.4], [-606, -1534, 2], [-630, -1541, 2.6]]) { g.beginPath(); g.ellipse(x, z, s, s * 0.5, 0.5, 0, 7); g.fill(); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; for (let i = 0; i < 170000; i++) { const x = R() * W, y = R() * W, l = 1 + R() * 2.2; g.fillStyle = ['rgba(34,46,18,.2)', 'rgba(196,200,130,.16)', 'rgba(120,130,76,.2)', 'rgba(222,212,160,.12)'][Math.floor(R() * 4)]; g.fillRect(x, y, 1.6, l); } for (let i = 0; i < 1500; i++) { g.fillStyle = R() < 0.6 ? 'rgba(250,250,240,.75)' : 'rgba(245,215,60,.8)'; g.fillRect(R() * W, R() * W, 1.8, 1.8); }
  });

  /** Polygons with texture coordinates, one mesh per material. */
  class Sheets {
    constructor() { this.m = new Map(); }
    add(mat, P, uv) { let g = this.m.get(mat); if (!g) this.m.set(mat, g = { p: [], u: [] }); let q = P.map((p, i) => [p, uv[i]]); const [a, b, c] = P, ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); if (ny < 0) q = q.reverse(); for (let i = 1; i < q.length - 1; i++) for (const v of [q[0], q[i], q[i + 1]]) { g.p.push(...v[0]); g.u.push(...v[1]); } }
    /** Flat piece whose first edge is level; the texture runs along that edge, `s` metres to a tile. */
    flat(mat, P, s) { const [a, b] = P, L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, e = [(b[0] - a[0]) / L, (b[2] - a[2]) / L]; this.add(mat, P, P.map(p => { const x = p[0] - a[0], y = p[1] - a[1], z = p[2] - a[2], u = x * e[0] + z * e[1]; return [u / s, Math.hypot(y, x - e[0] * u, z - e[1] * u) / s]; })); }
    done(G) { for (const [mat, g] of this.m) { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(g.p, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(g.u, 2)); q.computeVertexNormals(); const m = new T.Mesh(q, mat); m.castShadow = m.receiveShadow = true; G.add(m); } }
  }

  /** Leaves and long grass: cut-out cards that take their light from the shape of the whole crown. */
  function leafy(tex) { const m = Mat.lit(new T.MeshLambertMaterial({ map: tex.map, alphaMap: tex.alphaMap, alphaTest: 0.4, vertexColors: true, side: T.DoubleSide })), first = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { first(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'); }; m.customProgramCacheKey = () => 'leafy'; return m; }
  class Cards {
    constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
    card(o, a, b, n, col) { const k = this.p.length / 3; for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { this.p.push(o[0] + a[0] * s + b[0] * t, o[1] + a[1] * s + b[1] * t, o[2] + a[2] * s + b[2] * t); this.n.push(...n); this.u.push(s * 0.5 + 0.5, t); this.c.push(col.r, col.g, col.b); } this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    mesh(mat, shadow) { const g = new T.BufferGeometry(); for (const [k, v, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(v, n)); g.setIndex(this.i); const m = new T.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; return m; }
  }
  /** A crown made of a few lumps of leaves. */
  function crown(K, R, x, y, z, r, h, lumps, cards, tint, size) {
    const c = new T.Color(), blobs = Array.from({ length: lumps }, (_, i) => { const a = i * 2.4 + R(), q = i ? 0.55 : 0; return [Math.cos(a) * r * q, (0.25 + 0.65 * (i / lumps)) * h, Math.sin(a) * r * q, r * (0.5 + R() * 0.22)]; });
    for (let i = 0; i < cards; i++) {
      const [bx, by, bz, br] = blobs[i % lumps], u = R() * 2 - 1, a = R() * 6.283, s = Math.sqrt(1 - u * u), q = 0.72 + 0.3 * R(), n = [s * Math.cos(a), u, s * Math.sin(a)], k = size * (0.75 + R() * 0.6), o = [x + bx + n[0] * br * q, y + by + n[1] * br * q * 0.85, z + bz + n[2] * br * q];
      const t = R() * 6.283, up = new T.Vector3(Math.cos(t) * 0.5, 0.6 + R() * 0.5, Math.sin(t) * 0.5).normalize(), side = new T.Vector3(R() - 0.5, (R() - 0.5) * 0.5, R() - 0.5).cross(up).normalize(), m = [n[0] * 0.8 + bx / r * 0.4, n[1] * 0.7 + 0.55, n[2] * 0.8 + bz / r * 0.4], L = Math.hypot(...m) || 1;
      c.set(tint).multiplyScalar(0.8 + 0.34 * ss(-0.8, 0.9, n[1]) + (R() - 0.5) * 0.22); K.card([o[0] - up.x * k, o[1] - up.y * k, o[2] - up.z * k], [side.x * k, side.y * k, side.z * k], [up.x * 2 * k, up.y * 2 * k, up.z * 2 * k], m.map(v => v / L), c);
    }
  }

  function build(P) {
    const G = new T.Group(), R = rng(63), b = new Builder(), glass = new Builder(), sh = new Sheets(), lamps = P.lamps, light = (x, y, z, s = 6, r, k = 1) => lamps.push({ p: [x, y, z], c: '#ffe0b0', s, ...(r ? { r, k } : {}) }); P.group.add(G);
    const mat = (c, o = {}) => Mat.lit(new T.MeshLambertMaterial({ map: texture(c), side: T.DoubleSide, ...o })), stone = mat(rubble(R)), tile = mat(pantiles(R)), roof = mat(sheet(R)), board = mat(boards(R)), deck = mat(planks(R));

    /* ring wall, leaning in a little, with a course of capping stones */
    { let run = 0; WALL.forEach((p, i) => { const q = WALL[(i + 1) % WALL.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), out = v => { const l = Math.hypot(v[0] - C[0], v[1] - C[1]); return [v[0] + (v[0] - C[0]) / l * 0.7, v[1] + (v[1] - C[1]) / l * 0.7]; }, p0 = out(p), q0 = out(q); sh.add(stone, [[p0[0], -1, p0[1]], [q0[0], -1, q0[1]], [q[0], TOP, q[1]], [p[0], TOP, p[1]]], [[run / 9, 0], [(run + L) / 9, 0], [(run + L) / 9, 10.2 / 9], [run / 9, 10.2 / 9]]); run += L; }); }

    /* lawns: rings shrinking towards the middle, so the edge follows the wall */
    {
      const rim = []; WALL.forEach((p, i) => { const q = WALL[(i + 1) % WALL.length], n = Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.4); for (let k = 0; k < n; k++) rim.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); });
      const N = 34, n = rim.length, pos = [], uv = [], idx = []; for (let j = 0; j <= N; j++) for (const p of rim) { const k = 1 - Math.pow(j / N, 1.25), x = C[0] + (p[0] - C[0]) * k, z = C[1] + (p[1] - C[1]) * k; pos.push(x, height(x, z), z); uv.push((x - C[0]) / 150 + 0.5, 0.5 - (z - C[1]) / 150); }
      for (let j = 0; j < N; j++) for (let i = 0; i < n; i++) { const a = j * n + i, c = j * n + (i + 1) % n; idx.push(a, c, c + n, a, c + n, a + n); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.map((_, i) => idx[i - i % 3 + 2 - i % 3])); g.computeVertexNormals(); } const m = new T.Mesh(g, mat(lawn(R), { side: T.FrontSide })); m.receiveShadow = true; G.add(m);
    }

    /* the gun tower, and the lower building curled round its south and east sides */
    const [tx, tz] = TW, cyl = (r0, r1, y0, y1, seg, m, ru, rv, a0 = 0, a1 = PI * 2) => { const g = new T.CylinderGeometry(r0, r1, y1 - y0, seg, 1, true, a0, a1), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * ru, u.getY(i) * rv); const o = new T.Mesh(g, m); o.position.set(tx, (y0 + y1) / 2, tz); o.castShadow = o.receiveShadow = true; G.add(o); };
    const A0 = -0.175, A1 = 2.618, polar = (r, a, y) => [tx + Math.sin(a) * r, y, tz + Math.cos(a) * r];                                     // angle from south, turning east
    cyl(10.2, 10.35, 9, 20.2, 48, stone, 7, 1.25); cyl(10.05, 10.05, 20.2, 21.6, 48, board, 24, 1); cyl(0.06, 11.1, 21.35, 27.4, 24, roof, 24, 1); b.surf(S.plain).cyl(0.12, 0.3, 0.7, tx, 27.6, tz, '#8a8783', 8); cyl(11.1, 10.05, 21.3, 21.4, 48, board, 24, 1);
    cyl(23.4, 23.55, 8.6, 15.5, 48, stone, 7, 0.76, A0, A1); cyl(10.2, 24.1, 15.3, 20.15, 20, roof, 20, 1.6, A0 - 0.02, A1 + 0.04);
    for (const a of [A0, A0 + A1]) { const p = polar(10, a, 9), q = polar(23.5, a, 9); sh.flat(stone, [p, q, polar(23.5, a, 15.4), polar(10, a, 20.1)], 9); }
    for (let i = 0; i < 16; i++) { const a = i * PI / 8 + 0.2, p = polar(10.08, a, 20.85); b.box(1, 0.95, 0.12, ...p, '#ece8dd', a); const q = polar(10.13, a, 20.85); for (const s of [-0.22, 0.22]) glass.box(0.34, 0.72, 0.12, q[0] + Math.cos(a) * s, q[1], q[2] - Math.sin(a) * s, '#28343b', a); }
    for (const [a, y, w, h, r] of [[-0.75, 12.6, 1.9, 3.1, 10.35], [-1.5, 16.8, 0.8, 1, 10.35], [-0.85, 17.2, 0.8, 1, 10.35], [-2.3, 16.8, 0.8, 1, 10.35], [3.2, 16.6, 0.8, 1, 10.35], [0.35, 12.9, 0.7, 0.9, 23.5], [0.8, 12.9, 0.7, 0.9, 23.5], [1.25, 12.2, 2, 2.6, 23.5], [1.7, 12.9, 0.7, 0.9, 23.5], [2.1, 12.9, 0.7, 0.9, 23.5]]) { const p = polar(r, a, y); b.box(w + 0.5, h + 0.4, 0.3, ...p, '#a69c88', a); const q = polar(r + 0.1, a, y); b.box(w, h, 0.3, ...q, h > 2 ? '#3b2a24' : '#20272a', a); }
    { const p = polar(23.2, 0.02, 13.4), y = [p[0], 0, p[2]]; for (const [w, h, d] of [[4.2, 8.4, 2.2]]) { const f = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(q => [y[0] + q[0], y[2] + q[1]]); f.forEach((q, i) => { const n = f[(i + 1) % 4]; sh.flat(stone, [[q[0], 9.5, q[1]], [n[0], 9.5, n[1]], [n[0], 9.5 + h, n[1]], [q[0], 9.5 + h, q[1]]], 9); }); sh.flat(stone, f.map(q => [q[0], 9.5 + h, q[1]]), 9); } }

    /** House in its own frame: u along the ridge, v across. `hip` is how far the ridge stops short of each end; 0 makes a gable. */
    const house = (x, z, a, w, d, h, rise, cover, hip, o = {}) => {
      const c = Math.cos(a), s = Math.sin(a), y = height(x, z) - 0.1, at = (u, v, t) => [x + u * c - v * s, y + t, z + u * s + v * c], e = 0.45, drop = 0.18, W = w / 2 + e, V = d / 2 + e, r0 = -w / 2 + hip[0] - (hip[0] ? 0 : e), r1 = w / 2 - hip[1] + (hip[1] ? 0 : e), sc = o.sc || 3.2, wall = o.wall || '#efece2', box = (bw, bh, bd, u, v, t, col, B = b) => B.box(bw, bh, bd, ...at(u, v, t), col, -a);
      b.surf(S.concrete); box(w, h + 1.6, d, 0, 0, h / 2 - 0.8, wall); b.surf(S.plain); box(w + 0.16, 0.5, d + 0.16, 0, 0, 0.15, '#8b877c');
      for (const v of [-1, 1]) sh.flat(cover, [at(-W, v * V, h - drop), at(W, v * V, h - drop), at(r1, 0, h + rise), at(r0, 0, h + rise)], sc);
      for (const [k, r, i] of [[-1, r0, 0], [1, r1, 1]]) if (hip[i]) sh.flat(cover, [at(k * W, -V, h - drop), at(k * W, V, h - drop), at(r, 0, h + rise)], sc); else { b.surf(S.concrete); const g = new T.Shape(); g.moveTo(-d / 2, 0); g.lineTo(d / 2, 0); g.lineTo(0, rise * d / 2 / V); g.closePath(); const m = new T.ExtrudeGeometry(g, { depth: 0.2, bevelEnabled: false }).rotateY(PI / 2).translate(k > 0 ? w / 2 - 0.2 : -w / 2, 0, 0); b.add(m, wall, ...at(0, 0, h), 0, -a); }
      const trim = o.trim || '#9aa0a0', bar = (p, q) => b.beam(p, q, 0.24, trim); b.surf(S.plain); bar(at(r0, 0, h + rise + 0.05), at(r1, 0, h + rise + 0.05)); for (const [k, r, i] of [[-1, r0, 0], [1, r1, 1]]) if (hip[i]) for (const v of [-1, 1]) bar(at(k * W, v * V, h - drop + 0.05), at(r, 0, h + rise + 0.05)); else for (const v of [-1, 1]) b.beam(at(k * W, v * V, h - drop), at(k * W, 0, h + rise), 0.2, '#e9e5da');
      for (const v of [-1, 1]) b.beam(at(-W, v * V, h - drop - 0.06), at(W, v * V, h - drop - 0.06), 0.16, '#55585a');
      const win = (u, v, along) => { const f = (bw, bh, off, du, dy, col, B) => along ? box(bw, bh, 0.1, u + du, v + Math.sign(v) * off, h * 0.55 + dy, col, B) : box(0.1, bh, bw, u + Math.sign(u) * off, v + du, h * 0.55 + dy, col, B); f(1.32, 1.42, 0.02, 0, 0, '#d9d7cd'); f(1.1, 1.2, 0.06, 0, 0, '#2b373d', glass); f(0.09, 1.2, 0.1, 0, 0, '#f4f2ea'); for (const q of [-0.2, 0.2]) f(1.1, 0.06, 0.1, 0, q, '#f4f2ea'); f(1.5, 0.12, 0.08, 0, -0.76, '#a8a59b'); };
      const n = Math.floor((w - 1.6) / 3.1); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 3.1; for (const v of [-1, 1]) if ((i + (v > 0 ? 1 : 3)) % 5 === 2) { box(1.3, 2.3, 0.12, u, v * d / 2, 1.2, '#dcd9ce'); box(1.02, 2.05, 0.18, u, v * d / 2, 1.1, o.door || '#5c2f28'); box(1.7, 0.25, 1, u, v * (d / 2 + 0.5), 0.12, '#8d8a80'); } else win(u, v * d / 2, true); } for (const k of [-1, 1]) for (const v of [-d / 4, d / 4]) win(k * w / 2, v, false);
      for (const u of o.stacks || []) { b.surf(S.concrete); box(1, rise + 2.7, 0.9, u, 0.6, h + (rise + 2.7) / 2 - 0.4, '#f1eee6'); b.surf(S.plain); box(1.2, 0.18, 1.1, u, 0.6, h + rise + 2, '#d9d5c9'); for (const v of [-0.4, 0.4]) box(1, 0.5, 0.14, u, 0.6 + v, h + rise + 2.45, '#f1eee6'); box(1.2, 0.16, 1.1, u, 0.6, h + rise + 2.75, '#e4e0d5'); box(0.8, 0.44, 0.6, u, 0.6, h + rise + 2.4, '#1c1c1c'); }
    };
    house(-563.8, -1569.6, 0.905, 35.6, 10.2, 3.1, 3.9, tile, [4.5, 0], { stacks: [-9, 7] });                                    // the commandant's house, now the café
    house(-565.4, -1588.6, 1.571, 11.6, 9, 3.1, 3.4, tile, [3.4, 3.4], { stacks: [1.4] });                                     // Falkenskiold's mess
    house(-593.4, -1552.4, 0.978, 21.4, 8.9, 3.1, 3.2, tile, [4, 4], { stacks: [-6, 4.5] });                                     // guard and arrest house
    house(-570.5, -1545.4, -0.785, 21.5, 7.2, 2.9, 1.5, roof, [3, 3], { stacks: [-5, 4], sc: 1.6, trim: '#3d3f41', door: '#e6e3d8' }); house(-561.5, -1547.5, 0.62, 9.6, 6.6, 2.7, 1.2, roof, [0, 2], { sc: 1.6, trim: '#3d3f41' });   // Lavell's house
    house(-592, -1577.5, 1.57, 5.4, 4.4, 2.3, 1.6, tile, [0, 0], { wall: '#8c3b2c' });                                              // fire pump shed

    /* wartime concrete: the gun pits, one gun, and the control position in the north wall */
    for (const [x, z, gun] of [[-579.5, -1514.5], [-536, -1554.2], [-556.6, -1602], [-636, -1615], [-637, -1562.6, 1], [-627.4, -1522.6]]) {
      const y = height(x, z); b.surf(S.concrete).cyl(4.1, 4.3, 1.1, x, y + 0.2, z, '#a19f94', 20); b.surf(S.plain).cyl(3.4, 3.4, 0.1, x, y + 0.79, z, '#6e6f68', 20); for (let i = 0; i < 20; i++) { const t = i * PI / 10; b.surf(S.concrete).box(1.24, 0.5, 0.5, x + Math.cos(t) * 3.8, y + 0.95, z + Math.sin(t) * 3.8, '#aeaba0', PI / 2 - t); }
      if (gun) b.surf(S.steel).cyl(0.5, 0.9, 1.2, x, y + 1.4, z, '#5d655a', 10).box(1.7, 1.1, 1.5, x, y + 2.2, z, '#5d655a', 0.6).beam([x, y + 2.4, z], [x - 3.6, y + 4.4, z + 1.4], 0.2, '#4c534a');
    }
    b.surf(S.concrete).box(13, 5.4, 8.6, -601.5, 10, -1619, '#98958a', -0.28).box(13.8, 0.5, 9.4, -601.5, 12.9, -1619, '#a5a297', -0.28).surf(S.plain).box(9, 0.7, 0.3, -602.8, 11.6, -1623.6, '#1d2224', -0.28);

    /* the small light, the flagstaff and its pennant */
    { const x = -623, z = -1555.5, y = height(x, z); b.surf(S.plain).box(2, 2.6, 2, x, y + 1.2, z, '#f3f1ea', 0.3).box(2.06, 0.7, 1.2, x, y + 1.8, z, '#26333a', 0.3).box(1.2, 0.7, 2.06, x, y + 1.8, z, '#26333a', 0.3).box(2.4, 0.16, 2.4, x, y + 2.55, z, '#b23a2c', 0.3).add(new T.ConeGeometry(1.75, 1.3, 4).rotateY(PI / 4), '#b23a2c', x, y + 3.25, z, 0, 0.3).cyl(0.16, 0.16, 0.5, x, y + 4.05, z, '#b23a2c', 8); lamps.push({ p: [x, y + 2, z], c: '#fff1d6', s: 11, blink: 6, off: 1, day: 1 }); }
    { const x = -608, z = -1543, y = height(x, z); b.cyl(0.07, 0.15, 19, x, y + 9.5, z, '#f4f3ee', 10).cyl(0.17, 0.17, 0.25, x, y + 19.1, z, '#d9b04a', 8);
      const t = texture(canvas(256, 48, g => { g.fillStyle = '#ba0c2f'; g.fillRect(0, 0, 256, 48); g.fillStyle = '#fff'; g.fillRect(0, 15, 256, 18); g.fillStyle = '#00205b'; g.fillRect(0, 20, 256, 8); })), pg = new T.PlaneGeometry(6.4, 1.15, 16, 1), p = pg.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 6.4 + 0.5; p.setXYZ(i, u * 6.2, p.getY(i) * (1 - u * 0.86) - u * u * 1.6, Math.sin(u * 8) * 0.35 * u); } pg.computeVertexNormals(); const f = new T.Mesh(pg, Mat.lit(new T.MeshLambertMaterial({ map: t, side: T.DoubleSide }))); f.position.set(x, y + 18.1, z); f.rotation.y = 0.5; G.add(f); }

    /* the gate, with its arched door, in the wall towards the quay */
    const gx = -549.8, gz = -1526.5, ga = Math.atan2(-51, 65), gc = Math.cos(ga), gs = Math.sin(ga), gate = (u, v, y) => [gx + u * gc - v * gs, y, gz + u * gs + v * gc];   // v towards the sea
    {
      const B = (w, h, d, u, v, y, c) => b.box(w, h, d, ...gate(u, v, y), c, -ga); b.surf(S.plaster); B(5.6, 6.9, 0.9, 0, 0.55, 6.1, '#c3bfb1'); for (const u of [-2.3, 2.3]) B(1.1, 6.2, 0.5, u, 1.1, 5.9, '#cfcbbd'); b.surf(S.plain); B(6.6, 0.45, 1.6, 0, 0.7, 9.3, '#d6d2c5'); B(6, 0.35, 1.3, 0, 0.7, 8.7, '#bdb9ab'); B(2.6, 0.7, 0.2, 0, 1.05, 8.1, '#dedacd');
      const s = (r, y0) => { const q = new T.Shape(); q.moveTo(-r, y0); q.lineTo(r, y0); q.absarc(0, 2.5, r, 0, PI, false); q.closePath(); return q; }; b.add(new T.ExtrudeGeometry(s(1.72, 0), { depth: 0.25, bevelEnabled: false }), '#aaa698', ...gate(0, 0.95, 3.4), 0, -ga).add(new T.ExtrudeGeometry(s(1.42, 0), { depth: 0.3, bevelEnabled: false }), '#4d2424', ...gate(0, 0.98, 3.4), 0, -ga); for (const u of [-0.95, -0.48, 0, 0.48, 0.95]) B(0.05, 3.4, 0.05, u, 1.3, 5.1, '#2a1313'); light(...gate(-3.4, 1.8, 6.6), 6, 50, 1.1);
    }

    /* the landing: a stone-faced quay below the gate, then the footbridge down to the floating pontoon */
    {
      const Yq = 3.4, n = QUAY.length, g = new T.ShapeGeometry(new T.Shape(QUAY.map(p => new T.Vector2(p[0], -p[1])))).rotateX(-PI / 2).translate(0, Yq, 0), q = Builder.prototype; b.surf(S.concrete).add(g, '#b3aea0');
      QUAY.forEach((p, i) => { const r = QUAY[(i + 1) % n], L = Math.hypot(r[0] - p[0], r[1] - p[1]); sh.flat(stone, [[p[0], -3, p[1]], [r[0], -3, r[1]], [r[0], Yq, r[1]], [p[0], Yq, p[1]]], 6); if (i === 0 || i > 4) return; b.surf(S.concrete).beam([p[0], Yq + 0.15, p[1]], [r[0], Yq + 0.15, r[1]], 0.6, '#c4c0b3'); b.surf(S.plain); for (let d = 0; d <= L; d += 2.4) b.box(0.08, 1.1, 0.08, p[0] + (r[0] - p[0]) * d / L, Yq + 0.7, p[1] + (r[1] - p[1]) * d / L, '#4b5052'); for (const y of [0.75, 1.2]) b.beam([p[0], Yq + y, p[1]], [r[0], Yq + y, r[1]], 0.06, '#4b5052'); });
      const a = Math.atan2(PD[1], PD[0]), Y = (s, o, y) => { const v = pier(s, o); return [v[0], y, v[1]]; }, B = (w, h, d, s, o, y, c) => b.box(w, h, d, ...Y(s, o, y), c, -a);
      b.surf(S.concrete); B(9, 6.6, 6, 8, 0, 0.35, '#aaa698'); B(9.6, 0.3, 6.6, 8, 0, 3.7, '#bdb9ac'); b.surf(S.plain); for (const o of [-2.6, 2.6]) { for (let s = 4; s <= 12; s += 2) B(0.08, 1.1, 0.08, s, o, 4.4, '#4b5052'); b.beam(Y(4, o, 4.95), Y(12, o, 4.95), 0.07, '#4b5052'); }
      const s0 = 12, s1 = 33, y0 = 3.85, y1 = 1.55, yb = s => y0 + (y1 - y0) * (s - s0) / (s1 - s0), N = 9; sh.flat(deck, [Y(s0, -1, y0), Y(s1, -1, y1), Y(s1, 1, y1), Y(s0, 1, y0)], 2);                                   // truss footbridge
      b.surf(S.steel); for (const o of [-1.1, 1.1]) { b.beam(Y(s0, o, y0 - 0.1), Y(s1, o, y1 - 0.1), 0.2, '#c9cccb').beam(Y(s0, o, y0 + 1.2), Y(s1, o, y1 + 1.2), 0.14, '#c9cccb'); for (let i = 0; i <= N; i++) { const s = s0 + (s1 - s0) * i / N, t = s0 + (s1 - s0) * (i + 1) / N; b.beam(Y(s, o, yb(s) - 0.1), Y(s, o, yb(s) + 1.2), 0.09, '#c9cccb'); if (i < N) b.beam(Y(s, o, yb(s) + (i % 2 ? 1.2 : -0.1)), Y(t, o, yb(t) + (i % 2 ? -0.1 : 1.2)), 0.07, '#c9cccb'); } }
      const p0 = 29, p1 = 53, m = (p0 + p1) / 2, L = p1 - p0; b.surf(S.concrete); B(L, 1.9, 8, m, 0, 0.45, '#8f8d83'); sh.flat(deck, [Y(p0, -4, 1.45), Y(p1, -4, 1.45), Y(p1, 4, 1.45), Y(p0, 4, 1.45)], 2.4); b.surf(S.plain);                      // pontoon
      B(12, 0.06, 4.4, m + 2, 0, 1.5, '#93392e'); for (const o of [-3.85, 3.85]) { B(L, 0.35, 0.3, m, o, 1.62, '#77644d'); for (let s = p0 + 1.5; s < p1; s += 3) B(0.8, 1.3, 0.35, s, o * 1.06, 0.75, '#1b1d1e'); for (const s of [p0 + 3, m, p1 - 3]) { const v = Y(s, o * 0.9, 1.85); b.cyl(0.2, 0.16, 0.6, ...v, '#2b2f31', 8); } } for (const s of [p0 + 0.3, p1 - 0.3]) B(0.3, 0.35, 8, s, 0, 1.62, '#77644d');
      for (const [s, o] of [[p0 + 5, -4.6], [p1 - 5, -4.6], [p0 + 5, 0], [p1 + 0.7, 0]]) if (o || s > p1) { const v = Y(s, o, 1.5); b.surf(S.steel).cyl(0.35, 0.35, 9, ...v, '#6d5a4a', 12).surf(S.plain).cyl(0.05, 0.42, 0.5, v[0], 6.2, v[2], '#e8e4d8', 12); }           // guide piles
      for (const s of [m - 6, m + 8]) { B(2.4, 0.12, 0.5, s, -2.9, 2, '#8a6b48'); for (const d of [-0.9, 0.9]) B(0.12, 0.5, 0.45, s + d, -2.9, 1.7, '#3d4143'); } B(1.1, 1.7, 0.1, p0 + 1.4, 2.6, 2.6, '#23507c'); B(0.7, 0.9, 0.7, p0 + 1.4, -2.6, 1.95, '#e07a2c');
      for (const s of [p0 + 1, p1 - 1]) { const v = Y(s, -3.3, 4); b.cyl(0.07, 0.1, 5.2, ...v, '#5d6466', 8).box(0.7, 0.18, 0.4, v[0], 6.6, v[2], '#5d6466', -a); light(v[0], 6.4, v[2], 6, 42, 1); }
      { const x = -489, z = -1607, w = 0.35; b.surf(S.concrete).box(9, 0.9, 5, x, 0.3, z, '#86847a', w); const c = Math.cos(w), s = Math.sin(w), k = (u, v) => [x + u * c + v * s, 0.8, z - u * s + v * c]; sh.flat(deck, [k(-4.5, -2.5), k(4.5, -2.5), k(4.5, 2.5), k(-4.5, 2.5)], 2.4); }                                      // swimming raft
    }
    /* the old timber jetty on the south-west shore, on its forest of piles */
    { const a = [-588, -1491], e = [-0.68, 0.733], at = (s, o, y) => [a[0] + e[0] * s - e[1] * o, y, a[1] + e[1] * s + e[0] * o]; sh.flat(deck, [at(0, -1.6, 3.2), at(24, -1.6, 3.2), at(24, 1.6, 3.2), at(0, 1.6, 3.2)], 2); b.surf(S.plain); for (const o of [-1.5, 1.5]) { b.beam(at(0, o, 3), at(24, o, 3), 0.3, '#5e4a38').beam(at(4, o, 4.2), at(24, o, 4.2), 0.1, '#6b5643'); for (let s = 1; s <= 24; s += 2.3) { b.beam(at(s, o * 1.05, -4), at(s, o, 3), 0.34, s % 2 ? '#54422f' : '#46372a'); if (s > 3) b.beam(at(s, o, 3.1), at(s, o, 4.25), 0.1, '#6b5643'); } } for (let s = 3; s < 23; s += 4.6) b.beam(at(s, -1.6, 0), at(s + 2.3, 1.6, 2.8), 0.18, '#54422f'); for (const [s, o] of [[27, 2], [29, -2], [32, 1]]) b.beam(at(s, o, -4), at(s, o, 2.6), 0.45, '#46372a'); }
    for (const [x, z] of [[-603, -1496], [-640, -1512], [-568, -1497], [-519, -1520], [-516, -1546], [-540, -1512]]) { const y = x > -545 ? 3.4 : 1.6; b.surf(S.plain).cyl(0.07, 0.1, 5, x, y + 2.5, z, '#50575a', 8).box(0.8, 0.16, 0.4, x, y + 5, z, '#50575a'); light(x, y + 4.8, z, 6, 45, 0.9); }

    /* fence behind the wall */
    { let left = 0; WALL.forEach((p, i) => { const q = WALL[(i + 1) % WALL.length], f = v => [C[0] + (v[0] - C[0]) * 0.93, C[1] + (v[1] - C[1]) * 0.93], a = f(p), c = f(q), L = Math.hypot(c[0] - a[0], c[1] - a[1]); for (; left < L; left += 3) { const x = a[0] + (c[0] - a[0]) * left / L, z = a[1] + (c[1] - a[1]) * left / L, y = height(x, z); b.box(0.07, 1.3, 0.07, x, y + 0.6, z, '#6c7274'); } left -= L; for (let k = 0; k < 10; k++) { const v = t => { const x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t; return [x, height(x, z), z]; }, m = v(k / 10), n = v((k + 1) / 10); for (const y of [0.65, 1.2]) b.beam([m[0], m[1] + y, m[2]], [n[0], n[1] + y, n[2]], 0.03, '#7c8284'); } }); }

    /* trees, shrubs and the long grass */
    {
      const leaves = leafy(spray(R, ['#56693a', '#657945', '#7b8c52', '#4c5f34', '#8a985a'])), straw = leafy(spray(R, ['#a8966a', '#bda97c', '#8f7f56', '#cbb98e', '#8b8c5c'], true)), K = new Cards(), B = new Cards(), greens = ['#dfe8c8', '#c9d8b0', '#eef0cf', '#b9cba6'], c = new T.Color();
      for (const [x, z, h, r, tint] of [[-586, -1564, 10.5, 4.6], [-579, -1556, 9.5, 4.2, '#e8cf98'], [-584, -1556.5, 8.6, 3.8], [-576, -1563.5, 7.5, 3.2, '#e2b98a'], [-588, -1587, 9.5, 4.8], [-581.5, -1592, 7.4, 3.6], [-551, -1545.5, 7.6, 3.4, '#ddc090'], [-556.5, -1537.5, 8.8, 4], [-548, -1552, 6.8, 3], [-574, -1575.5, 6.6, 2.8], [-583, -1548.5, 7.8, 3.4], [-554.5, -1589, 6.4, 3], [-577.5, -1528, 7, 3.4]]) {
        const y = height(x, z) - 0.2, t = tint || greens[Math.floor(R() * 4)], fork = h * 0.32; b.surf(S.plain).beam([x, y, z], [x + 0.2, y + fork, z - 0.1], 0.5, '#5b4e40'); for (let i = 0; i < 6; i++) { const a = i * 1.05 + R(), q = r * (0.35 + R() * 0.35); b.beam([x + 0.2, y + fork * (0.8 + R() * 0.2), z - 0.1], [x + Math.cos(a) * q, y + h * (0.55 + R() * 0.25), z + Math.sin(a) * q], 0.2, '#665847'); }
        crown(K, R, x, y + fork * 0.75, z, r, h - fork * 0.75 - r * 0.45, 7, 330, t, 0.85);
      }
      for (const [x, z, r] of [[-600, -1536.5, 2.6], [-604, -1539, 2.2], [-596, -1535, 2], [-588, -1537.5, 2.1], [-592, -1534, 1.7], [-633, -1532, 2], [-630, -1529, 1.6], [-588, -1607, 2.6], [-629, -1604, 1.8], [-541, -1562, 2.3], [-539, -1567, 1.9], [-543, -1573, 2.4], [-546, -1581, 2], [-550, -1589, 2.3], [-546, -1543, 2.2], [-537, -1545, 1.8], [-566, -1528, 2], [-572, -1522, 1.7], [-560, -1532, 1.8], [-606, -1551.5, 1.4], [-574, -1604, 1.5]]) crown(K, R, x, height(x, z) - 0.4, z, r, r * 0.9, 4, Math.round(60 + r * 34), R() < 0.2 ? '#e0c08c' : greens[Math.floor(R() * 4)], 0.62);
      WALL.forEach((p, i) => { const q = WALL[(i + 1) % WALL.length], ex = q[0] - p[0], ez = q[1] - p[1], L = Math.hypot(ex, ez), inx = C[0] - (p[0] + q[0]) / 2, inz = C[1] - (p[1] + q[1]) / 2, sg = Math.sign(-ez * inx + ex * inz), nx = -ez / L * sg, nz = ex / L * sg; for (let k = 0; k < L * 13; k++) { const t = R(), o = R() ** 1.5 * 4.6 - 0.12, x = p[0] + ex * t + nx * o, z = p[1] + ez * t + nz * o; if (edge(WALL, x, z) < -0.3) continue; const a = R() * PI, w = 0.55 + R() * 0.4, h = (0.75 + R() * 0.65) * (o > 3 ? 0.7 : 1), hang = o < 0.5 ? 0.45 : 0.12; c.set(R() < ss(0.6, 4.4, o) * 0.85 ? '#b9cc86' : R() < 0.3 ? '#f0dcc0' : '#ffffff').multiplyScalar(0.72 + R() * 0.45); B.card([x, height(x, z) - 0.12, z], [Math.cos(a) * w, 0, Math.sin(a) * w], [-nx * hang, h, -nz * hang], [-nx * 0.35, 0.93, -nz * 0.35], c); } });
      G.add(K.mesh(leaves, true), B.mesh(straw, false));
    }

    /* visitors, tables and tents; put away for the winter */
    {
      const v = new Builder().surf(S.plain), coat = ['#b23a34', '#2c5a8c', '#e0a63a', '#3f7a5a', '#d9d6cc', '#6a4a86', '#2b3440', '#e07a4a'], pick = a => a[Math.floor(R() * a.length)], person = (x, y, z) => { const a = R() * 6; v.box(0.36, 0.85, 0.24, x, y + 0.42, z, pick(['#2b3440', '#4a5568', '#8a7a62']), a).box(0.5, 0.65, 0.28, x, y + 1.15, z, pick(coat), a).add(new T.SphereGeometry(0.14, 8, 6), '#d9a888', x, y + 1.62, z).add(new T.SphereGeometry(0.15, 8, 5), pick(['#3a2a1e', '#7a5a34', '#c9a86a']), x, y + 1.67, z); };
      for (const [x, z, n] of [[-600, -1546, 4], [-612, -1538, 3], [-581, -1541, 3], [-572, -1553, 4], [-630, -1570, 3], [-618, -1604, 3], [-579, -1571, 2]]) for (let i = 0; i < n; i++) { const p = x + (R() - 0.5) * 6, q = z + (R() - 0.5) * 6; person(p, height(p, q), q); } for (const [x, z] of [[-535, -1518], [-528, -1522], [-519, -1535], [-518, -1552]]) person(x, 3.4, z); for (const s of [38, 41, 44.5, 46]) { const p = pier(s, R() * 3 - 1.5); person(p[0], 1.5, p[1]); }
      for (const [x, z] of [[-598, -1549.5], [-585, -1535], [-610, -1540], [-625, -1595], [-615, -1606], [-554, -1563], [-550, -1558]]) { const y = height(x, z); v.box(1.9, 0.1, 0.8, x, y + 0.75, z, '#8a6b48', 0.4); for (const o of [-0.75, 0.75]) v.box(1.9, 0.08, 0.3, x + o * 0.39, y + 0.45, z + o * 0.92, '#8a6b48', 0.4); v.box(0.1, 0.7, 1.4, x, y + 0.4, z, '#6b5239', 0.4); }
      for (const [x, z, a] of [[-634, -1583, 0.3], [-633.5, -1590, 0.5]]) { const y = height(x, z), g = new T.Shape(); g.moveTo(-2.4, 0); g.lineTo(-2.2, 1.3); g.lineTo(0, 2.7); g.lineTo(2.2, 1.3); g.lineTo(2.4, 0); g.closePath(); v.add(new T.ExtrudeGeometry(g, { depth: 5, bevelEnabled: false }).translate(0, 0, -2.5), '#8fa58c', x, y, z, 0, a); }
      const m = v.mesh(); P.summer = m; G.add(m);
    }
    G.add(b.mesh()); sh.done(G); const gm = Mat.lit(new T.MeshLambertMaterial({ vertexColors: true, emissive: '#ffcd86', emissiveIntensity: 0, side: T.DoubleSide })); Models.glow.mats.push(gm); G.add(new T.Mesh(glass.geometry(), gm));
    light(-588, 13, -1570, 5, 40, 0.9); light(-624, 14, -1548, 0, 50, 0.9); light(-590, 13, -1600, 0, 45, 0.7);
  }
  window.Munkholmen = { build, WALL, QUAY, edge, height };
})();
