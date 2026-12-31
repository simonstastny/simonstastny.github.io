/* Trondheim port: surface textures and harbour lighting, shared by everything solid.
 *
 * Textures are drawn at start-up as grey detail and packed into the channels of two images.
 * Each Builder part names its surface (see SURF); the shader projects it along the nearest axis,
 * in metres, so nothing needs UVs. The same shader adds pools of light from the port's floodlights. */
(function () {
  'use strict';
  const T = THREE, N = 512, MAX_POOLS = 36;
  const SURF = { plain: 0, concrete: 1, cladding: 2, plaster: 3, steel: 4, tiles: 5, ground: 6, facade: 7, paint: 8, worn: 9 };   // paint: steel at small-boat scale, with rust; worn: the same after years at sea
  const METRES = [1, 46, 14, 9, 24, 7, 60, 12.8, 8, 5];                  // size of one texture tile

  function rng(a) { return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }
  /** Tileable cloudy noise, 0..1. */
  function clouds(seed, first) {
    const out = new Float32Array(N * N), R = rng(seed); let sum = 0;
    for (let c = first, a = 1; c <= 128; c *= 2, a *= 0.62) {
      const g = Float32Array.from({ length: c * c }, R), st = c / N; sum += a;
      for (let y = 0; y < N; y++) { const fy = y * st, iy = fy | 0; let ty = fy - iy; ty = ty * ty * (3 - 2 * ty); const r0 = iy * c, r1 = (iy + 1) % c * c;
        for (let x = 0; x < N; x++) { const fx = x * st, ix = fx | 0, jx = (ix + 1) % c; let tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
          out[y * N + x] += a * ((g[r0 + ix] * (1 - tx) + g[r0 + jx] * tx) * (1 - ty) + (g[r1 + ix] * (1 - tx) + g[r1 + jx] * tx) * ty); } }
    }
    for (let i = 0; i < N * N; i++) out[i] /= sum; return out;
  }
  function draw(seed, base, fn, cloud) {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d', { willReadFrequently: true }), R = rng(seed);
    g.fillStyle = `rgb(${base},${base},${base})`; g.fillRect(0, 0, N, N);
    const wrap = (x, y, r, f) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) if (x + ox > -r && x + ox < N + r && y + oy > -r && y + oy < N + r) { g.save(); g.translate(x + ox, y + oy); f(); g.restore(); } };
    const blot = (r, a, light) => { const x = R() * N, y = R() * N, sx = 0.5 + R(); wrap(x, y, r * 1.6, () => { g.scale(sx, 1); const q = g.createRadialGradient(0, 0, 0, 0, 0, r), v = light ? 255 : 0; q.addColorStop(0, `rgba(${v},${v},${v},${a})`); q.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r); }); };
    const streak = (len, w, a) => { const x = R() * N, y = R() * N; wrap(x, y, len, () => { const q = g.createLinearGradient(0, 0, 0, len); q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(-w / 2, 0, w, len); }); };
    const line = (x, y, w, h, a, light) => { const v = light ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(x, y, w, h); };
    fn({ g, R, blot, streak, line });
    const d = g.getImageData(0, 0, N, N), grain = rng(seed + 9), out = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) out[(N - 1 - (i / N | 0)) * N + i % N] = Math.max(0, Math.min(255, d.data[i * 4] + (grain() - 0.5) * 14 + (cloud ? (cloud[i] - 0.5) * 210 : 0)));
    return out;
  }
  function pack(a, b, c, e) {
    const d = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { d[i * 4] = a[i]; d[i * 4 + 1] = b[i]; d[i * 4 + 2] = c[i]; d[i * 4 + 3] = e ? e[i] : 255; }
    const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  }

  // Worn hardstanding: cloudy, with stains, hairline cracks, tyre marks and odd patches. No regular joints.
  const concrete = draw(11, 208, ({ g, R, blot }) => {
    for (let i = 0; i < 22; i++) blot(3 + R() * 9, 0.34); for (let i = 0; i < 14; i++) blot(14 + R() * 34, 0.16);
    for (let i = 0; i < 5; i++) { g.save(); g.translate(80 + R() * 350, 80 + R() * 350); g.rotate(R() * 3); g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},.10)`; g.beginPath(); const n = 6; for (let k = 0; k < n; k++) { const a = k / n * 6.283, q = 16 + R() * 30; g.lineTo(Math.cos(a) * q * 1.5, Math.sin(a) * q); } g.fill(); g.restore(); }
    for (let i = 0; i < 16; i++) { let x = R() * N, y = R() * N, a = R() * 6.283; g.strokeStyle = `rgba(0,0,0,${0.16 + R() * 0.2})`; g.lineWidth = 0.8 + R(); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 18; k++) { a += (R() - 0.5) * 1.1; x += Math.cos(a) * 7; y += Math.sin(a) * 7; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 7; i++) { const x = 60 + R() * 390, y = 60 + R() * 390, a = R() * 6.283, c = (R() - 0.5) * 160; g.strokeStyle = 'rgba(0,0,0,.09)'; g.lineWidth = 3; for (const o of [0, 14]) { g.beginPath(); g.moveTo(x + o * Math.sin(a), y - o * Math.cos(a)); g.quadraticCurveTo(x + Math.cos(a) * 60 - Math.sin(a) * c * 0.3, y + Math.sin(a) * 60 + Math.cos(a) * c * 0.3, x + Math.cos(a) * 130 + o * Math.sin(a), y + Math.sin(a) * 130 - o * Math.cos(a)); g.stroke(); } }
  }, clouds(5, 4));
  const cladding = draw(22, 232, ({ R, blot, streak, line }) => {
    for (let i = 0; i < 64; i++) { line(i * 8, 0, 3, N, 0.17); line(i * 8 + 4, 0, 2, N, 0.3, true); }
    for (let i = 0; i < 4; i++) line(i * 128, 0, 128, N, R() * 0.08);
    for (let i = 0; i < 2; i++) line(0, i * 256, N, 4, 0.3);
    for (let i = 0; i < 26; i++) blot(20 + R() * 60, 0.12); for (let i = 0; i < 34; i++) streak(60 + R() * 190, 3 + R() * 9, 0.22);
  });
  const plaster = draw(33, 230, ({ R, blot, streak, line }) => {
    for (let i = 0; i < 50; i++) blot(20 + R() * 70, 0.12, R() < 0.4);
    for (let y = 0; y < 32; y++) { line(0, y * 16, N, 1.5, 0.13); for (let x = 0; x < 16; x++) { const o = y % 2 * 16; line(x * 32 + o, y * 16, 1.5, 16, 0.12); if (R() < 0.16) line(x * 32 + o, y * 16, 32, 16, 0.12); } }
    for (let i = 0; i < 18; i++) streak(50 + R() * 140, 8 + R() * 22, 0.16);
  });
  const steel = draw(44, 236, ({ R, blot, streak, line }) => {
    for (let i = 0; i < 34; i++) blot(24 + R() * 80, 0.10, R() < 0.4);
    for (let y = 0; y < 8; y++) { const o = y % 2 * 128; for (let x = 0; x < 2; x++) line((x * 256 + o) % N, y * 64, 256, 64, R() * 0.09); line(0, y * 64, N, 2, 0.26); line(0, y * 64 + 2, N, 1, 0.35, true); for (let x = 0; x < 2; x++) line((x * 256 + o) % N, y * 64, 2, 64, 0.26); }
    for (let i = 0; i < 46; i++) streak(40 + R() * 170, 2 + R() * 6, 0.12 + R() * 0.3); for (let i = 0; i < 40; i++) blot(3 + R() * 8, 0.4);
  });
  const tiles = draw(55, 226, ({ R, blot, line }) => {
    for (let y = 0; y < 16; y++) { for (let x = 0; x < 16; x++) line(x * 32 + (y % 2) * 16, y * 32, 30, 32, R() * 0.2); line(0, y * 32, N, 5, 0.36); }
    for (let x = 0; x < 32; x++) line(x * 16, 0, 2, N, 0.12); for (let i = 0; i < 16; i++) blot(20 + R() * 60, 0.16);
  });
  const ground = draw(66, 218, ({ R, blot }) => { for (let i = 0; i < 260; i++) blot(6 + R() ** 2 * 70, 0.16, R() < 0.45); for (let i = 0; i < 500; i++) blot(2 + R() * 5, 0.25, R() < 0.4); });

  // Quarry stone: mottled, veined and pitted
  const rock = draw(88, 176, ({ g, R, blot }) => {
    for (let i = 0; i < 70; i++) blot(8 + R() * 50, 0.2, R() < 0.5); for (let i = 0; i < 420; i++) blot(1.5 + R() * 5, 0.42, R() < 0.35);
    for (let i = 0; i < 34; i++) { let x = R() * N, y = R() * N, a = R() * 6.283; const pale = R() < 0.3; g.strokeStyle = pale ? 'rgba(255,255,255,.35)' : `rgba(0,0,0,${0.3 + R() * 0.35})`; g.lineWidth = 1 + R() * 2.4; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) { a += (R() - 0.5) * 0.9; x += Math.cos(a) * 10; y += Math.sin(a) * 10; g.lineTo(x, y); } g.stroke(); }
  }, clouds(17, 8));

  // House fronts: 3.2 m bays and storeys, so walls set on that grid get whole windows
  const facade = draw(77, 228, ({ g, R, blot, streak, line }) => {
    for (let i = 0; i < 20; i++) blot(20 + R() * 60, 0.12); for (let i = 0; i < 16; i++) streak(40 + R() * 90, 5 + R() * 12, 0.12);
    for (let y = 0; y < 4; y++) { line(0, y * 128 + 122, N, 6, 0.16); for (let x = 0; x < 4; x++) { const X = x * 128 + 38, Y = y * 128 + 26; line(X - 6, Y - 6, 64, 80, 0.55, true); g.fillStyle = 'rgb(46,46,46)'; g.fillRect(X, Y, 52, 68); line(X + 24, Y, 4, 68, 0.7, true); line(X, Y + 24, 52, 4, 0.7, true); line(X - 9, Y + 72, 70, 5, 0.35); } }
  });

  /* Container sheet: eight liveries, one per row. Red is shading, green is white lettering, blue is rust.
     Each row holds a long side, then a door end, then a roof. */
  const boxes = (() => {
    const W = 2048, H = 2048, RH = 256, layer = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); return g; };
    const shade = layer(), paint = layer(), rust = layer(), R = rng(99), names = ['NORDHAVN', '', 'ATLAS', 'EVERTIDE', '', 'SOLVEIG', 'KORAL', ''];
    const rect = (g, x, y, w, h, v, a = 1) => { g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(x, y, w, h); };
    for (let k = 0; k < 8; k++) {
      const y = k * RH; rect(shade, 0, y, W, RH, 226);
      for (let x = 14; x < 1266; x += 24) { rect(shade, x, y + 12, 8, RH - 26, 168); rect(shade, x + 8, y + 12, 4, RH - 26, 205); rect(shade, x + 20, y + 12, 4, RH - 26, 252); }
      for (let x = 1548; x < 2040; x += 20) { rect(shade, x, y + 10, 6, RH - 20, 184); rect(shade, x + 14, y + 10, 4, RH - 20, 246); }
      for (const [a, b] of [[0, 1280], [1280, 1536], [1536, 2048]]) { rect(shade, a, y, b - a, 10, 150); rect(shade, a, y + RH - 14, b - a, 14, 120); rect(shade, a, y, 12, RH, 150); rect(shade, b - 12, y, 12, RH, 150); for (const cx of [a, b - 16]) for (const cy of [y, y + RH - 14]) rect(shade, cx, cy, 16, 14, 70); }
      rect(shade, 1406, y + 10, 4, RH - 24, 60);                                               // doors: gap, lock rods, handles, hinges
      for (const x of [1318, 1372, 1440, 1494]) { rect(shade, x, y + 12, 7, RH - 28, 250); rect(shade, x + 7, y + 12, 3, RH - 28, 110); rect(shade, x - 5, y + 150, 26, 6, 80); for (const h of [30, 90, 200]) rect(shade, x - 4, y + h, 15, 7, 130); }
      rect(paint, 1448, y + 42, 56, 5, 215); rect(paint, 1448, y + 54, 40, 4, 190); for (let i = 0; i < 5; i++) rect(paint, 1448, y + 74 + i * 8, 30 + R() * 26, 3, 170);
      rect(paint, 1120, y + 34, 120, 9, 215); rect(paint, 1160, y + 50, 80, 7, 190);
      if (names[k]) { paint.fillStyle = 'rgb(235,235,235)'; paint.font = `700 ${k % 3 === 0 ? 128 : 104}px "Barlow Condensed", "Arial Narrow", sans-serif`; paint.textBaseline = 'middle'; paint.letterSpacing = '8px'; paint.fillText(names[k], k % 2 ? 90 : 420, y + 136); }
      for (let i = 0; i < 26; i++) { const x = R() * W, b = R() < 0.6, h = 14 + R() * 60, yy = b ? y + RH - 14 - h * 0.6 : y + 10, q = rust.createLinearGradient(0, yy, 0, yy + h); q.addColorStop(b ? 1 : 0, `rgba(255,255,255,${0.35 + R() * 0.4})`); q.addColorStop(b ? 0 : 1, 'rgba(255,255,255,0)'); rust.fillStyle = q; rust.fillRect(x, yy, 4 + R() * 26, Math.min(h, y + RH - yy)); }
      for (let i = 0; i < 9; i++) { const x = R() * W, yy = y + 30 + R() * 190, q = 4 + R() * 13, gr = rust.createRadialGradient(x, yy, 0, x, yy, q); gr.addColorStop(0, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); rust.fillStyle = gr; rust.fillRect(x - q, yy - q, q * 2, q * 2); }
    }
    const a = shade.getImageData(0, 0, W, H).data, b = paint.getImageData(0, 0, W, H).data, c = rust.getImageData(0, 0, W, H).data, d = new Uint8Array(W * H * 4), n = clouds(31, 8);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, o = ((H - 1 - y) * W + x) * 4; d[o] = Math.max(0, Math.min(255, a[i] + (n[(y % N) * N + x % N] - 0.5) * 95)); d[o + 1] = b[i]; d[o + 2] = c[i]; d[o + 3] = 255; }
    const t = new T.DataTexture(d, W, H); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  })();

  const U = {
    uBox: { value: boxes },
    uTa: { value: pack(concrete, cladding, plaster, facade) }, uTb: { value: pack(steel, tiles, ground, rock) },
    uPp: { value: Array.from({ length: MAX_POOLS }, () => new T.Vector4(0, -999, 0, 1)) }, uPc: { value: Array.from({ length: MAX_POOLS }, () => new T.Vector3()) }, uPk: { value: 0 }, uSnow: { value: 0 },
  };

  /** Give a Lambert material harbour lighting, and surface textures: per vertex (`true`) or one for all (a SURF id).
   *  `own` holds surfaces that only one model has (ids from 10 up), as pieces of shader: { key, head, colour, normal, glow, light }; see nordlys.js. */
  function lit(mat, surf = false, own = null) {
    const per = surf === true, box = surf === 'container', stone = surf === 'rock', tex = per || surf > 0;
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute float afloat;varying vec3 vWP,vOP,vON,vSnow;varying float vS;${per ? 'attribute float surf;' : ''}${box ? 'attribute float livery;varying vec2 vBx;' : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wq=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;
        #endif
        vWP=(modelMatrix*wq).xyz;vSnow=afloat>.5?wq.xyz+vec3(0.,.6,0.):vWP;vOP=position;vON=normal;vS=${per ? 'surf' : box || stone ? '0.' : (+surf).toFixed(1)};${box ? 'vBx=vec2(uv.x,(livery+.008+uv.y*.984)/8.);' : ''}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWP,vOP,vON,vSnow;varying float vS;uniform sampler2D uTa,uTb;uniform vec4 uPp[${MAX_POOLS}];uniform vec3 uPc[${MAX_POOLS}];uniform float uPk,uSnow;${box ? 'uniform sampler2D uBox;varying vec2 vBx;' : ''}
        float tileSize(float s){return ${METRES.map((m, i) => i < METRES.length - 1 ? `s<${i}.5?${m.toFixed(1)}:` : m.toFixed(1)).join('')};}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\n float lamplit=0.;vec3 bare=diffuseColor.rgb;' + (tex ? `
        {vec3 an=abs(vON);vec2 q=an.y>.6?vOP.xz:(an.x>an.z?vOP.zy:vOP.xy);vec2 uv=q/tileSize(vS);
        vec4 A=texture2D(uTa,uv);vec3 B=texture2D(uTb,uv).rgb;float big=texture2D(uTb,q/260.+.37).b;
        float d=vS<.5?1.:vS<1.5?A.r:vS<2.5?A.g:vS<3.5?A.b:vS<4.5?B.r:vS<5.5?B.g:vS<6.5?B.b:vS<7.5?A.a:B.r;float worn=vS>7.5?smoothstep(.86,.5,d)*.85:0.;if(vS>8.5){float c=texture2D(uTa,q/11.+.21).r;worn=max(worn,smoothstep(.72,.5,c)*.8);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.55,.48),smoothstep(.74,.95,c)*.38);}
        float turned=texture2D(uTa,mat2(.8,.6,-.6,.8)*q/103.).r;if(vS>.5&&vS<1.5)d=d*.55+turned*.45;   // second scale hides the repeat
        if(vS>.5){d*=.86+.24*big;d=pow(d,1.6)*1.16;diffuseColor.rgb*=d*mix(vec3(1.),vec3(1.06,.9,.76),clamp(1.-d,0.,1.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.075,.03),worn);}
        if(vS>6.5&&vS<7.5&&an.y<.6){vec2 cell=floor(q/3.2);float px=fwidth(q.x)+fwidth(q.y),k=fract(sin(dot(cell,vec2(12.98,78.23))+floor(vOP.x/12.8)*3.7)*43758.5);vec2 w=abs(fract(q/3.2)-.5)*3.2-vec2(.62,.8);float pane=clamp(.5-w.x/px,0.,1.)*clamp(.5-w.y/px,0.,1.);lamplit=mix(step(A.a,.3),pane,clamp((px-.12)/.2,0.,1.))*mix(step(.62,k),.38,clamp((px-1.6)/2.5,0.,1.))*min(uPk,1.);}}` : box ? `
        {vec3 t=texture2D(uBox,vBx).rgb;float sh=t.r*1.12;diffuseColor.rgb*=sh;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.12,.055)*sh,t.b*.75);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.79,.75)*sh,t.g*.92);}` : stone ? `
        {vec3 an=abs(normalize(cross(dFdx(vWP),dFdy(vWP))));vec2 q=an.y>.6?vWP.xz:(an.x>an.z?vWP.zy:vWP.xy);   // in world space: the stones are scaled instances
        float d=texture2D(uTb,q/7.).a*.62+texture2D(uTb,mat2(.8,.6,-.6,.8)*q/19.).a*.38,m=texture2D(uTa,q/31.+.4).r;
        diffuseColor.rgb*=pow(d*1.45,1.7);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.42,.2)*d,smoothstep(.78,.9,m)*smoothstep(1.5,3.,vWP.y)*.55);      // lichen up in the dry
        float tide=vWP.y+(d-.6)*2.2;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.1,.035)*(d+.35),smoothstep(1.5,.5,tide)*.88);
        if(uSnow>0.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.85,.92),smoothstep(.45,.85,an.y)*smoothstep(1.6,2.8,vWP.y+m)*.85*uSnow);}`  : '') + (stone ? '' : `
        if(uSnow>0.){float n=texture2D(uTa,vSnow.xz/47.).r*.6+texture2D(uTa,vSnow.zx/13.).r*.4,k=smoothstep(.22,.7,vON.y)*smoothstep(.35,.62,n+.12)*step(1.,vSnow.y);
        ${per || box || !tex ? '' : 'float sat=max(bare.r,max(bare.g,bare.b))-min(bare.r,min(bare.g,bare.b)),lu=dot(bare,vec3(.33));k*=mix(1.,.3,smoothstep(.05,.02,sat)*smoothstep(.22,.17,lu));'}
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.85,.92)*(.78+.3*n),k*.93*uSnow);}`))
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if(uPk>.001){vec3 wn=inverseTransformDirection(normal,viewMatrix),sum=vec3(0.);
          for(int i=0;i<${MAX_POOLS};i++){vec3 d=uPp[i].xyz-vWP;float r2=dot(d,d),R=uPp[i].w,a=max(0.,1.-r2/(R*R));sum+=uPc[i]*a*a*(max(dot(wn,d)/sqrt(r2+1.),0.)*.85+.15)/(1.+r2/900.);}
          reflectedLight.directDiffuse+=sum*uPk*diffuseColor.rgb;}
        reflectedLight.directDiffuse+=vec3(1.,.66,.3)*lamplit*.75;`);
      if (own) {
        const put = (k, at, code) => { sh[k] = sh[k].replace(at, at + '\n' + code); }, F = 'fragmentShader';
        sh[F] = sh[F].replace('{vec3 an=abs(vON);', '{float vS=vS>9.5?0.:vS;vec3 an=abs(vON);');               // the shared surfaces leave these parts alone
        put('vertexShader', '#include <common>', 'varying vec3 vOy,vOz;'); put('vertexShader', '#include <project_vertex>', 'vOy=normalMatrix*vec3(0.,1.,0.);vOz=normalMatrix*vec3(0.,0.,1.);');
        sh[F] = sh[F].replace('void main() {', 'varying vec3 vOy,vOz;' + own.head + '\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\n' + own.colour);
        put(F, '#include <normal_fragment_maps>', own.normal); put(F, '#include <emissivemap_fragment>', own.glow); sh[F] = sh[F].replace('if(uPk>.001){vec3 wn', own.light + '\nif(uPk>.001){vec3 wn');
      }
    };
    mat.customProgramCacheKey = () => 'lit' + (per ? 'v' : surf) + (own ? own.key : '');
    return mat;
  }
  /** For whatever rides the waves: its snow belongs to its own decks. Otherwise snow comes and goes with the height above the sea, and slides over the deck as she sails. */
  function afloat(object) { object.traverse(o => { if (o.isMesh && !o.geometry.attributes.afloat) { const n = o.geometry.attributes.position.count; o.geometry.setAttribute('afloat', new T.BufferAttribute(new Float32Array(n).fill(1), 1)); } }); return object; }
  window.Mat = { SURF, lit, afloat, U, MAX_POOLS };
})();
