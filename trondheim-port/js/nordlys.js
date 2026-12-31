/* Trondheim port: MS Nordlys (1994), the coastal express at Pir I, after photographs from Wikimedia Commons. 121.8 m long, 19.2 m wide.
 * Heights and places are measured in a side view. `d` is metres from the tip of the bow, y metres above the water, x to starboard; port lies at the quay. */
(function () {
  'use strict';
  const T = THREE, S = Mat.SURF, { Builder, canvasTex, glow } = Models, { max, min, abs, sin, cos, PI } = Math;
  const L = 121.8, B = 9.6, BLACK = '#23282d', RED = '#c2231c', WHITE = '#f3f3ef', SHADE = '#dfe1de', GREEN = '#5f8f7b', DARK = '#26313a', ORANGE = '#e2571d', STEEL = '#8d9698', INK = '#24282c';
  /* heights: black up to BL, red up to RD, promenade deck PR, then decks 7 and 8 and the roof */
  const BL = 5.4, RD = 8.2, PR = 11.6, D7 = 14.5, D8 = 17.4, RF = 20.1, SIDES = [-1, 1], AFT = 112;
  const at = (x, y, d) => [x, y, d - 61], lerp = (a, c, t) => a + (c - a) * t, clamp = t => max(0, min(1, t));

  /* ---- the hull: where the stem is at each height, and half the width of the ship at each place ---- */
  const stem = y => 10.5 * Math.pow(max(0, 1 - max(0, y) / 9.75), 0.92), stern = y => 120.4 - max(0, 5 - y) * 0.36;
  function half(d, y) {
    const k = clamp(y / 9.6), f = 1 - Math.pow(1 - clamp((d - stem(y)) / lerp(46, 27, k)), lerp(1.7, 2.4, k)), q = clamp((d - 94) / 26);
    return B * f * (1 - 0.03 * q * q) * (1 - 0.42 * q * q * Math.pow(clamp((4.6 - y) / 4.9), 1.6));
  }
  const skin = (sd, d, y, out = 0) => at(sd * (half(d, y) + out), y, d);

  /* ---- her surfaces, drawn in metres on the ship herself: steel plates with their welds, slightly hollow between the frames as on every real ship; streaks where the rain runs
     off; rust below the anchors; a pale line of salt and weed at the water; decks worn by feet; and glass that mirrors the sky ---- */
  const HULL = 10, WALL = 11, DECK = 12, GLASS = 13, SMOOTH = 14;
  const OF = { [BLACK]: HULL, [RED]: HULL, '#7d2e25': HULL, [WHITE]: WALL, [SHADE]: WALL, [GREEN]: DECK, [DARK]: GLASS, [ORANGE]: SMOOTH, '#d14a17': SMOOTH, [INK]: SMOOTH };      // the surface goes by the colour of the paint
  const SKIN = { key: 'nordlys', head: `
    float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
    float seam(float d,float w,float px){return (1.-smoothstep(w,w+px,abs(d)))*min(1.,2.*w/px);}
    float near(float x,float l){return (fract(x/l+.5)-.5)*l;}`,
    colour: `vec2 bump=vec2(0.);float inside=1.,gloss=0.,glass=0.;
    if(vS>9.5){vec3 o=vOP,an=abs(vON),c=diffuseColor.rgb;bool flat_=an.y>.7;vec2 q=flat_?o.xz:vec2(an.z>.75?o.x:o.z,o.y);float px=fwidth(q.x)+fwidth(q.y)+1e-4,cl=ns(q*.13)*.6+ns(q*.47+7.)*.4,fine=1.-smoothstep(.03,.25,px),mid=1.-smoothstep(.15,.7,px);
      if(vS<10.5){                                                          // hull
        float row=floor(q.y/1.95),l=seam(near(q.y,1.95),.022,px)+seam(near(q.x+row*3.7,8.4),.022,px),run=ns(vec2(q.x*2.3,q.y*.16+row*0.))*ns(vec2(q.x*7.1,q.y*.3+3.)),dark=step(c.r,.05);
        bump=vec2(cos(q.x*8.976)*.045*mid,cos(q.y*3.222)*.03*mid)*(an.z>.75?0.:1.)+vec2(ns(q*.35)-.5,ns(q*.35+9.)-.5)*.05;
        c*=.84+.32*cl;c=mix(c,c*.6,min(1.,l)*.5*mix(.35,1.,fine));c+=dark*(vec3(.012,.014,.016)*smoothstep(.3,.75,cl)+vec3(.02,.022,.024)*smoothstep(.3,.65,run));c*=1.-(1.-dark)*.3*smoothstep(.3,.6,run);
        float scuff=ns(vec2(q.x*.22,q.y*11.))*ns(vec2(q.x*1.1+4.,q.y*3.));c+=dark*vec3(.03,.031,.03)*smoothstep(.45,.8,scuff)*smoothstep(1.2,2.2,q.y)*fine;                                // where fenders rub
        float tide=q.y+(ns(q*vec2(.8,.3))-.5)*.5;c=mix(c,vec3(.16,.18,.13),smoothstep(.95,.35,tide)*step(.0,q.y+.4)*(.3+.4*ns(q*vec2(3.,1.2))));                                             // salt and weed at the water
        float a=o.z+49.75,drip=smoothstep(.9,.1,abs(a+(ns(vec2(q.y*1.3,2.))-.5)*.5))*smoothstep(.6,4.4,q.y)*smoothstep(5.1,4.6,q.y)*step(o.z,-44.)*ns(vec2(q.x*9.,q.y*.5));                    // rust below the anchors
        float weep=smoothstep(.2,.0,abs(near(q.x+1.3,9.7)+(ns(vec2(q.y*2.,q.x))-.5)*.12))*smoothstep(3.6,5.3,q.y)*smoothstep(5.5,5.3,q.y)*step(.35,hs(vec2(floor((q.x+1.3)/9.7+.5),3.)));          // and below the pipes that drain the decks
        c=mix(c,vec3(.23,.085,.03),clamp(drip*.95+weep*.42,0.,.8));gloss=.1;}
      else if(vS<11.5){                                                     // white walls
        float t=q.y-11.6,row=floor(t/2.9),up=fract(t/2.9),l=seam(near(t,2.9),.018,px)+seam(near(q.x+row*2.1,6.2),.014,px)*.8;
        float drop=ns(vec2(q.x*5.3,row*3.+up*.35)),long_=smoothstep(.68,.95,drop)*smoothstep(.05,1.,up),dirt=smoothstep(.62,.9,ns(vec2(q.x*1.7,q.y*.22)));
        if(!flat_)bump=vec2(cos(q.x*8.976)*.022,cos(t*4.333)*.016)*mid+vec2(ns(q*.4)-.5,ns(q*.4+5.)-.5)*.03;
        c*=.93+.1*cl;c=mix(c,c*vec3(.66,.67,.68),min(1.,l)*.55);
        if(!flat_)c*=mix(vec3(1.),vec3(.8,.755,.68),clamp(long_*.55+dirt*.2,0.,1.)*mix(.6,1.,fine));else c*=mix(vec3(1.),vec3(.8,.8,.77),smoothstep(.45,.75,cl)*.6);gloss=.05;}
      else if(vS<12.5){                                                     // green decks: worn paint with sand in it, welds, damp patches
        float l=seam(near(q.x+1.2,2.4),.016,px)+seam(near(q.y+floor((q.x+1.2)/2.4+.5)*2.3,7.2),.016,px),worn=smoothstep(.5,.78,ns(q*vec2(.9,.28)+3.)*.65+ns(q*2.7)*.35);
        c*=.9+.18*cl;c=mix(c,vec3(.27,.31,.29),worn*.28);c*=1.-.14*smoothstep(.55,.85,ns(q*.31+20.));c*=1.+(hs(floor(q*42.))-.5)*.3*(1.-smoothstep(.01,.05,px));c=mix(c,c*.55,min(1.,l)*.6);}
      else if(vS<13.5){glass=1.;inside=.45+.85*ns(vec2(q.x*.83,floor(q.y/2.4)*7.));inside*=.82+.3*ns(q*vec2(5.,.6));c*=.8+.4*ns(q*vec2(.7,.5));}
      else{c*=.86+.24*cl;c*=1.-.16*smoothstep(.55,.85,ns(vec2(q.x*3.,q.y*.5)));gloss=.1;}
      diffuseColor.rgb=c;}`,
    normal: 'normal=normalize(normal+vOz*bump.x+vOy*bump.y);', glow: 'totalEmissiveRadiance*=inside;',
    light: `if(vS>9.5){vec3 V=normalize(vViewPosition),Rv=reflect(-V,normal);float F=pow(1.-clamp(dot(normal,V),0.,1.),4.),upw=dot(Rv,normalize(vOy));vec3 skyc=irradiance*RECIPROCAL_PI;
      reflectedLight.directDiffuse+=skyc*vec3(.86,.95,1.05)*(glass*(.09+.75*F)*mix(.3,1.25,smoothstep(-.12,.4,upw))*(.75+.5*ns(vOP.zy*vec2(.9,.6)+vOP.x))+gloss*F*4.*smoothstep(-.3,.3,upw));}` };
  let paint;
  /** `sailing`: under way, with her doors shut and no ramp or gangway out. */
  function build(sailing) {
    const G = new T.Group(), b = new Builder(), lit = new Builder().surf(GLASS), pane = new Builder(), R = Models.rng(94);
    { const add = b.add; b.add = function (g, col, ...at) { const was = this.id; if (was === S.plain) this.id = OF[col] || was; add.call(this, g, col, ...at); this.id = was; return this; }; }

    /** A flat face through the points, looking towards `out`. */
    const face = (o, P, col, out) => {
      const u = P[1].map((v, i) => v - P[0][i]), w = P[2].map((v, i) => v - P[0][i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
      const turn = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0, Q = turn ? [...P].reverse() : P, m = n.map(v => v / l * (turn ? -1 : 1)), p = [], N = [];
      for (let i = 2; i < Q.length; i++) for (const c of [Q[0], Q[i - 1], Q[i]]) { p.push(...c); N.push(...m); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); o.add(g, col);
    };
    /** Part of a four-sided wall [bottom left, bottom right, top right, top left], from u0 to u1 along and v0 to v1 up, a little in front of it. */
    const on = (o, q, u0, u1, v0, v1, off, col, out) => {
      const p = (u, v) => q[0].map((_, i) => lerp(lerp(q[0][i], q[1][i], u), lerp(q[3][i], q[2][i], u), v)), P = [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)], a = new T.Vector3(...P[1]).sub(new T.Vector3(...P[0])).cross(new T.Vector3(...P[3]).sub(new T.Vector3(...P[0]))).normalize();
      const s = a.x * out[0] + a.y * out[1] + a.z * out[2] < 0 ? -off : off; face(o, P.map(c => [c[0] + a.x * s, c[1] + a.y * s, c[2] + a.z * s]), col, out);
    };
    const glass = () => R() < 0.72 ? [lit, '#fff'] : [b, DARK];                 // most windows light up after dark
    /** A curved sheet of rows (y) and columns (d) along the hull, smooth, on both sides. */
    const sheet = (ys, d0, d1, col, n = 72) => { for (const sd of SIDES) {
      const p = [], ix = []; ys.forEach((y, j) => { for (let i = 0; i <= n; i++) { const t = i / n, a = d0 ? d0(y) : stem(y), d = a + (d1(y) - a) * (0.35 * t + 0.65 * t * t); p.push(...skin(sd, d, y)); if (j && i) { const o = j * (n + 1) + i, A = o - n - 2, C = o - n - 1, D = o - 1; sd > 0 ? ix.push(A, D, C, C, D, o) : ix.push(A, C, D, C, o, D); } } });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); b.add(g, col); } };
    const fan = (pts, y, col, up = 1) => { const c = [0, pts.reduce((t, p) => t + p[1], 0) / pts.length]; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; face(b, [c, p, q].map(([x, d]) => at(x, y, d)), col, [0, up, 0]); }); };
    const mirror = P => [...P, ...[...P].reverse().filter(p => p[0] > 1e-6).map(([x, d]) => [-x, d])];      // half an outline becomes a whole one
    /** Walls between two outlines of the same number of corners. */
    const shell = (P, y0, Q, y1, col, skip) => P.forEach((p, i) => { const j = (i + 1) % P.length; if (skip && skip(i)) return; const o = [(p[0] + P[j][0]) / 2, 0, (p[1] + P[j][1]) / 2 - P.reduce((s, v) => s + v[1], 0) / P.length]; const e = [-(P[j][1] - p[1]), 0, P[j][0] - p[0]]; const s = e[0] * o[0] + e[2] * o[2] < 0 ? -1 : 1; face(b, [at(p[0], y0, p[1]), at(P[j][0], y0, P[j][1]), at(Q[j][0], y1, Q[j][1]), at(Q[i][0], y1, Q[i][1])], col, [e[0] * s, 0.01, e[2] * s]); });
    const block = (P, y0, y1, col, top = col) => { shell(P, y0, P, y1, col); fan(P, y1, top); fan(P, y0, col, -1); };
    /** A shape drawn in the side view, as thick as from x0 to x1. */
    const profile = (P, x0, x1, col) => { const c = P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length], [0, 0]); P.forEach((p, i) => { const q = P[(i + 1) % P.length], m = [(p[0] + q[0]) / 2 - c[0], (p[1] + q[1]) / 2 - c[1]], e = [q[1] - p[1], -(q[0] - p[0])], s = e[0] * m[0] + e[1] * m[1] < 0 ? -1 : 1; face(b, [at(x0, p[1], p[0]), at(x1, p[1], p[0]), at(x1, q[1], q[0]), at(x0, q[1], q[0])], col, [0, e[1] * s, e[0] * s]); });
      for (const [x, o] of [[x0, -1], [x1, 1]]) face(b, P.map(p => at(x, p[1], p[0])), col, [o, 0, 0]); };
    const box = (w, h, l, x, y, d, col, ...r) => b.box(w, h, l, x, y, d - 61, col, ...r), beam = (p, q, t, col) => b.beam(at(...p), at(...q), t, col), post = (r0, r1, y0, y1, x, d, col, n = 10) => b.cyl(r1, r0, y1 - y0, x, (y0 + y1) / 2, d - 61, col, n);
    /** A railing along the points [x, d]: three bars and thin posts. */
    const rail = (P, y, h = 1.05, gap = 1.6, col = '#eceee9') => { for (let i = 1; i < P.length; i++) { const [p, q] = [P[i - 1], P[i]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = max(1, Math.round(l / gap)); for (const [v, t] of [[1, 0.09], [0.66, 0.045], [0.33, 0.045]]) beam([p[0], y + h * v, p[1]], [q[0], y + h * v, q[1]], t, col); for (let k = 0; k <= n; k++) box(0.06, h, 0.06, lerp(p[0], q[0], k / n), y + h / 2, lerp(p[1], q[1], k / n), col); } };
    const both = f => SIDES.forEach(f);

    /* ---- hull ---- */
    b.surf(S.plain);
    sheet([-2, -0.6, 0.3], null, stern, '#7d2e25'); sheet([0.3, 1.4, 2.6, 3.8, BL], null, stern, BLACK); b.surf(S.plain); sheet([BL, 6.1, 6.75], null, stern, RED); sheet([6.75, 7.5, RD], null, () => AFT, RED);
    const top = d => d < 16 ? 9.6 : d < 17 ? lerp(9.6, 12.4, d - 16) : d < 20.3 ? 12.4 : d < 21 ? lerp(12.4, PR, (d - 20.3) / 0.7) : PR;
    sheet([RD, 8.9, 9.6], null, () => AFT, WHITE);
    both(sd => { const D = [16, 17, 18.6, 20.3, 21, 24, 28, 33, 40, 60, 90, AFT]; for (let i = 1; i < D.length; i++) { const [a, c] = [D[i - 1], D[i]]; const low = d => { const q = skin(sd, d, 9.6); q[1] = 9.5; return q; }; face(b, [low(a), low(c), skin(sd, c, top(c)), skin(sd, a, top(a))], WHITE, [sd, 0, 0]); } });
    { /* the stern: slightly rounded across, black with a red edge */ const n = 10, bow = u => 1.4 * (1 - u * u); for (const [y0, y1, c] of [[-2, 0.3, '#7d2e25'], [0.3, 1.8, BLACK], [1.8, 3.6, BLACK], [3.6, BL, BLACK], [BL, 6.75, RED]]) for (let i = 0; i < n; i++) { const p = (j, y) => { const u = j / n * 2 - 1, d = stern(y); return at(u * half(d, y), y, d + bow(u)); }; face(b, [p(i, y0), p(i + 1, y0), p(i + 1, y1), p(i, y1)], c, [0, -0.1, 1]); } }
    /* knuckle and fender strips along the sides, and the slanting ones aft */
    both(sd => { const run = (y, d0, d1, t) => { for (let d = d0; d < d1 - 0.1;) { const e = min(d1, d + (d < 40 || d > 92 ? 3 : 12)); b.beam(skin(sd, d, y, 0.05), skin(sd, e, y, 0.05), t, '#363c42'); d = e; } };
      run(BL, 22, 113, 0.2); for (const y of [3.05, 1.95]) run(y, 30, 118, 0.22); for (const [d, y] of [[84.5, 1.95], [87, 1.95], [89.5, 3.05], [111, 3.05], [113.6, 3.05], [116.2, 3.05]]) b.beam(skin(sd, d - 1.1, y, 0.05), skin(sd, d + 0.6, y - 1.5, 0.05), 0.2, '#363c42'); });

    /* ---- windows and openings in the hull ---- */
    b.surf(S.plain);
    const port = (sd, d, y, w, h, off = 0.055, how) => { if (!how) port(sd, d, y, w + 0.16, h + 0.16, 0.015, [b, y < RD ? '#7f1a16' : '#a9b0b1']); const [o, c] = how || glass(), Y = [y - h / 2, ...(y - h / 2 < 9.6 && y + h / 2 > 9.6 ? [9.6] : []), y + h / 2]; for (let i = 1; i < Y.length; i++) face(o, [skin(sd, d - w / 2, Y[i - 1], off), skin(sd, d + w / 2, Y[i - 1], off), skin(sd, d + w / 2, Y[i], off), skin(sd, d - w / 2, Y[i], off)], c, [sd, 0, 0]); };
    const pair = (sd, d, y, n = 2, w = 0.46, h = 1.25) => { const [o, c] = glass(); for (let i = 0; i < n; i++) { const e = d + (i - (n - 1) / 2) * (w + 0.1); port(sd, e, y, w + 0.1, h + 0.14, 0.015, [b, '#a9b0b1']); port(sd, e, y, w, h, 0.055, [o, c]); } };
    const holes = (sd, d, y) => { for (const o of [-0.32, 0.32]) { const P = Array.from({ length: 8 }, (_, i) => skin(sd, d + o + cos(i * PI / 4) * 0.2, y + sin(i * PI / 4) * 0.2, 0.03)); face(b, P, '#05070a', [sd, 0, 0]); } };
    both(sd => {
      const quay = sd < 0, inDoor = d => quay && (d > 62.4 && d < 75) ;
      for (let i = 0; i < 17; i++) pair(sd, 19.3 + i * 2.29, 9.6); for (let d = 58.4; d < 95; d += 2.5) if (!inDoor(d)) quay ? port(sd, d, 9.7, 0.8, 0.75) : pair(sd, d, 9.6);      // deck 5; amidships port has only small windows, as there is the cargo hold
      for (let i = 0; i < 6; i++) pair(sd, 97 + i * 2.7, 9.6, 3, 0.52, 1.5);
      for (let d = 23.7; d < 106.5; d += 2.42) if (!inDoor(d) && !(quay && d > 41.5 && d < 45.8)) port(sd, d, 6.85, 0.72, 0.66); for (const d of [15.6, 17.4, 19.2, 21.2]) holes(sd, d, 6.85);
      for (let d = 27; d < 62; d += 2.42) holes(sd, d, 3.75); for (let d = 33; d < 60; d += 2.42) face(b, Array.from({ length: 8 }, (_, i) => skin(sd, d + cos(i * PI / 4) * 0.17, 1.2 + sin(i * PI / 4) * 0.17, 0.03)), '#05070a', [sd, 0, 0]);
      for (const d of [3.2, 5.4, 9.4, 11.6]) port(sd, d, 9.05, 0.7, 0.62, 0.04, [b, INK]); for (const d of [107.5, 109.8]) port(sd, d, 6.1, 0.9, 0.9, 0.04, [b, INK]);                     // openings for the ropes
      port(sd, 109.4, 7.5, 2.7, 1.05, 0.03, [b, '#77766c']); port(sd, 109.4, 7.86, 2.3, 0.1, 0.05, [lit, '#fff']);
      /* bow thruster and bulb marks, and the anchor in its pocket */
      for (const d of [22.6, 24.6]) { b.beam(skin(sd, d - 0.35, 1.15, 0.03), skin(sd, d + 0.35, 1.15, 0.03), 0.1, WHITE); b.beam(skin(sd, d, 0.8, 0.03), skin(sd, d, 1.5, 0.03), 0.1, WHITE); } port(sd, 11.2, 5, 1.5, 0.7, 0.04, [b, '#0b0d10']); b.beam(skin(sd, 10.6, 5.05, 0.15), skin(sd, 11.9, 5.05, 0.15), 0.28, '#4d4f4e').beam(skin(sd, 11.9, 4.75, 0.16), skin(sd, 11.9, 5.35, 0.16), 0.22, '#4d4f4e');
      /* a door outline forward */ for (const d of [42.2, 45.2]) b.beam(skin(sd, d, 0.6, 0.02), skin(sd, d, RD, 0.02), 0.09, '#0c0e11');
      for (const d of [36, 48, 60, 78, 90, 104]) box(0.12, 0.14, 1.1, sd * 9.66, 11.1, d, SHADE);                                                                                       // lamps under the rail
    });

    /* ---- foredeck ---- */
    { const P = []; for (let d = 1.2; d <= 17; d += 1.6) P.push([half(d, 8.5) * 0.985, d]); b.surf(S.plain); fan(mirror([[0, 0.9], ...P]), 8.55, GREEN); b.surf(S.plain);
      b.surf(S.plain).box(2.6, 1, 1.5, 0, 9.05, 9 - 61, STEEL).surf(S.plain); both(sd => { b.cyl(0.62, 0.62, 1.7, sd * 2.5, 9.5, 9.4 - 61, '#5e6a6a', 14, 0, PI / 2).cyl(0.85, 0.85, 0.12, sd * 1.7, 9.5, 9.4 - 61, STEEL, 16, 0, PI / 2).cyl(0.85, 0.85, 0.12, sd * 3.35, 9.5, 9.4 - 61, STEEL, 16, 0, PI / 2); for (const d of [5.4, 13]) for (const o of [-0.35, 0.35]) post(0.18, 0.18, 8.55, 9.3, sd * (d < 8 ? 2.2 : 5.6), d + o, INK, 8); }); box(1.7, 0.55, 1.7, 0, 8.85, 13.4, '#e4e7e4');
      post(0.09, 0.07, 9.5, 13.4, 0, 1.7, WHITE, 8); both(sd => beam([sd * 0.7, 9.5, 2.5], [0, 11.6, 1.7], 0.07, WHITE)); beam([0, 9.5, 0.7], [0, 11.6, 1.7], 0.07, WHITE); box(0.8, 0.08, 0.08, 0, 13.1, 1.7, WHITE); box(0.22, 0.3, 0.22, 0, 13.5, 1.7, WHITE); }
    /* the high white front behind it, in three flat parts leaning back a little */
    { const w = (d, y) => half(d, y) - 0.08, lo = mirror([[3.2, 14.6], [w(16, 8.55), 16], [w(17.6, 8.55), 17.6]]), hi = mirror([[3.2, 15.5], [w(17, 9.6), 17], [w(17.6, 9.6), 17.6]]); b.surf(S.plain); shell(lo, 8.55, hi, 12.4, WHITE); fan(hi, 12.36, SHADE); b.surf(S.plain); box(1.1, 1.9, 0.08, 1.6, 9.5, 14.7, SHADE); }

    /* ---- promenade deck and the houses on it ---- */
    { const P = []; for (const d of [17.2, 18.6, 20.3, 21, 24, 28, 33, 40, 60, 90, 101, AFT]) P.push([half(d, 9.6) - 0.01, d]); b.surf(S.plain); fan(mirror([...P, [9.4, 117], [6.8, 119.8]]), PR, GREEN); }
    b.surf(S.plain);
    const X1 = 8, front = [[3.5, 19], [6.6, 19.5], [X1, 21.2]];
    block(mirror([...front, [X1, 40.4], [5.9, 40.4], [5.9, 47.2]]), PR, D8, WHITE); block(mirror([[6.9, 47.2], [6.9, 79.3]]), PR, D8, WHITE); block(mirror([[X1, 79.2], [X1, 105]]), PR, D8, WHITE); block(mirror([[5.6, 104.9], [5.6, 109.6], [4.4, 110.8]]), PR, D8, SHADE);
    both(sd => { for (const P of [[[105, PR], [105, 18.7], [109, 16.35], [109, PR]], [[109, D7 - 0.2], [109, 16.35], [110.8, D7 + 0.6], [110.8, D7 - 0.2]]]) profile(P, sd * X1 - 0.12, sd * X1 + 0.12, WHITE); });      // the side wall goes on aft as a wind screen, in steps
    b.surf(S.plain);
    const side = (sd, x, d, y, w, h, how, off = 0.055) => { if (!how) side(sd, x, d, y, w + 0.16, h + 0.16, [b, '#a9b0b1'], 0.015); const [o, c] = how || glass(); face(o, [at(sd * (x + off), y - h / 2, d - w / 2), at(sd * (x + off), y - h / 2, d + w / 2), at(sd * (x + off), y + h / 2, d + w / 2), at(sd * (x + off), y + h / 2, d - w / 2)], c, [sd, 0, 0]); };
    both(sd => {
      for (let d = 24.5; d < 40; d += 2.2) { side(sd, X1, d, 15.7, 0.62, 0.6); side(sd, X1, d - 0.6, 12.95, 0.62, 0.6); box(0.35, 0.12, 0.9, sd * 8.15, 14.2, d + 1, SHADE); }
      side(sd, 5.9, 43, 15.4, 1.6, 1.7); side(sd, 5.9, 45.6, 15.4, 1.6, 1.7); side(sd, 5.9, 44, 12.7, 0.9, 1.9, [b, SHADE]);
      for (const d of [48.8, 51.1, 53.5]) { side(sd, 6.9, d, 15.7, 0.62, 0.6); side(sd, 6.9, d, 12.95, 0.62, 0.6); } for (let d = 56; d < 79; d += 2.4) side(sd, 6.9, d, 12.95, 0.75, 0.6);
      for (let i = 0; i < 7; i++) { side(sd, X1, 81.5 + i * 2.6, 15.85, 0.98, 1.7); box(0.4, 0.13, 1, sd * 8.17, 14.35, 82.8 + i * 2.6, SHADE); side(sd, X1, 81.5 + i * 2.6, 13.1, 0.72, 0.62); } for (let i = 7; i < 11; i++) side(sd, X1, 81.5 + i * 2.6 - (i > 9 ? 1 : 0), 13.1, 0.72, 0.62);
      /* the three bay windows */ for (const d of [99.4, 101.65, 103.9]) { profile([[d - 1.05, D7 + 0.3], [d + 1.05, D7 + 0.3], [d + 1.05, 16.9], [d + 0.7, 17.35], [d - 0.7, 17.35], [d - 1.05, 16.9]], sd * 8, sd * 8.42, WHITE); for (const o of [-0.46, 0.46]) side(sd, 8.42, d + o, 15.85, 0.74, 1.7); }
      box(0.1, 0.18, 90, sd * 9.45, PR + 0.08, 67, WHITE); rail([[9.42, 21], [9.45, 40], [9.42, 100], [9.3, AFT]].map(([x, d]) => [sd * min(x, half(d, 9.6) - 0.1), d]), PR, 1.1, 1.3);
    });

    /* ---- the panorama lounge: walls that lean in, big windows, and a row of small ones in the slope of the roof ---- */
    b.surf(S.plain);
    const ring = (P, k, fwd) => P.map(([x, d]) => [x - Math.sign(x) * min(abs(x), k), d + fwd(d) * k]), nose = d => d < 24.8 ? (25.8 - d) / 5.4 * 2 : 0;
    const lounge = (P, far, step, lean = 0.62) => { const q = [[D8 - 0.15, 0], [18.1, 0.08], [19.5, lean], [RF, lean + 0.73]].map(([y, k]) => [y, ring(P, k, far)]); shell(q[0][1], q[0][0], q[1][1], q[1][0], WHITE); shell(q[1][1], q[1][0], q[2][1], q[2][0], WHITE); shell(q[2][1], q[2][0], q[3][1], q[3][0], WHITE); fan(q[3][1], RF, GREEN); b.surf(S.plain);
      P.forEach((p, i) => { const j = (i + 1) % P.length, W = P[j]; if (p[1] > 46 && W[1] > 46 && abs(p[0] - W[0]) > 5) return; const len = Math.hypot(W[0] - p[0], W[1] - p[1]), n = Math.round(len / step), O = [(p[0] + W[0]), 0, abs(p[0] - W[0]) > 0.5 && p[1] < 30 ? -6 : 0]; if (!n || p[1] > 78 && W[1] > 78) return;
        const Q = (a, c) => [at(...pt(a, i)), at(...pt(a, j)), at(...pt(c, j)), at(...pt(c, i))], pt = (r, m) => [q[r][1][m][0], q[r][0], q[r][1][m][1]], w1 = Q(1, 2), w2 = Q(2, 3); for (let k = 0; k < n; k++) { const m = 0.14 / step, u0 = k / n + m / n * 1.2, u1 = (k + 1) / n - m / n * 1.2, [o, c] = glass(); if (len > 25 && p[1] > 40 && (k + 0.5) / n > 0 && ((p[1] + (W[1] - p[1]) * (k + 0.5) / n) > 73)) continue; on(o, w1, u0, u1, 0.06, 0.94, 0.03, c, O); on(b, w2, u0, u1, 0.22, 0.72, 0.03, '#5b6c74', [O[0], 6, O[2]]); } }); b.surf(S.plain); };
    lounge(mirror([[2.2, 20.4], [4.5, 20.8], [6.4, 21.7], [7.6, 23.1], [X1, 25], [X1, 47.3]]), nose, 1.13); lounge(mirror([[6.9, 47.25], [6.9, 79.3]]), () => 0, 1.19, 0.16);
    b.surf(S.plain); { const P = mirror([[2.6, 22.6], [5, 23.6], [6.2, 25.2], [6.2, 47]]); rail(P.slice(0, P.length), RF, 1.05, 1.5); both(sd => rail([[sd * 5.4, 47.3], [sd * 5.4, 77]], RF, 1.05, 1.6)); }

    /* ---- the bridge, with wings out to the ship's side, windows leaning outwards ---- */
    const BR = [[2.6, 16.1], [4.6, 17], [9.2, 17.3], [10.1, 18], [10.1, 21.6], [7.9, 22]], grow = k => mirror(BR.map(([x, d], i) => i < 5 ? [x + (i > 2 ? k : k * 0.4), d - (i < 4 ? k : 0)] : [x, d]));
    b.surf(S.plain); { const A = [[13.35, -0.7], [13.75, 0], [14.85, 0], [16.05, 0.34], [16.1, 0.62], [16.5, 0.45]].map(([y, k]) => [y, grow(k)]); for (let i = 1; i < A.length; i++) shell(A[i - 1][1], A[i - 1][0], A[i][1], A[i][0], i === 1 ? SHADE : WHITE); fan(A[0][1], 13.35, SHADE, -1); fan(A[5][1], 16.5, GREEN); b.surf(S.plain);
      const P = A[2][1], Q = A[3][1], N = P.length; for (let i = 0; i < N; i++) { const j = (i + 1) % N, len = Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]); if (P[i][1] > 21.7 || P[j][1] > 21.7 || len < 0.6) continue; const n = max(1, Math.round(len / 1.45)), q = [at(P[i][0], A[2][0], P[i][1]), at(P[j][0], A[2][0], P[j][1]), at(Q[j][0], A[3][0], Q[j][1]), at(Q[i][0], A[3][0], Q[i][1])]; for (let k = 0; k < n; k++) on(b, q, (k + 0.05) / n, (k + 0.95) / n, 0.04, 0.96, 0.03, DARK, abs(P[i][1] - P[j][1]) > 2 ? [P[i][0], 0, 0] : [P[i][0] * 0.05, 0, -1]); }
      both(sd => { rail([[sd * 7.8, 21.6], [sd * 10.3, 21.6], [sd * 10.3, 17.8], [sd * 9.3, 17.1], [sd * 4.7, 16.8], [0, 15.9]], 16.5, 1, 1.4); post(0.2, 0.2, 16.5, 17.6, sd * 9.4, 18.6, WHITE); b.cyl(0.4, 0.4, 0.6, sd * 9.4, 17.9, 18.6 - 61, WHITE, 12, PI / 2); rail([[sd * 10.15, 21.6], [sd * 10.9, 21.6], [sd * 10.9, 18], [sd * 10.15, 18]], 13.75, 1, 1.2); box(0.85, 0.12, 3.7, sd * 10.5, 13.7, 19.8, WHITE); }); }
    /* people's lookout below the bridge: windows in the front of deck 6 */ for (const x of [-4.8, -2.5, 0, 2.5, 4.8]) box(0.9, 0.7, 0.08, x, 13.1, abs(x) > 3.6 ? 19.15 : 18.97, DARK);

    /* ---- on the roof: the mast house, the house of the satellite aerial ---- */
    b.surf(S.plain); profile([[35, RF], [38, 22.9], [49.6, 22.9], [50.2, RF]], -3.2, 3.2, WHITE); profile([[56, RF], [58.2, 23.1], [67.4, 23.1], [68.4, RF]], -2.8, 2.8, WHITE); b.surf(S.plain);
    both(sd => { box(0.08, 1.8, 0.9, sd * 3.24, 21.4, 42.5, SHADE); box(0.08, 1.8, 0.9, sd * 2.84, 21.6, 66.3, SHADE); for (const [d, y, w] of [[59.5, 21.4, 0.8], [60.7, 21.6, 0.5], [61.8, 21.4, 0.7], [63.9, 21.3, 1.1], [64.2, 22.2, 0.7]]) box(0.16, 0.6, w, sd * 2.86, y, d, '#cfd3d1'); box(0.06, 0.9, 0.8, sd * 2.84, 22, 65.2, '#c9a04a'); });
    rail(mirror([[2.9, 41.5], [2.9, 49.3]]), 22.9, 1, 1.5);
    const dome = (x, d, y, r) => { b.add(new T.SphereGeometry(r, 20, 12, 0, PI * 2, 0, PI / 2), WHITE, x, y, d - 61); b.cyl(r, r * 0.96, r * 0.75, x, y - r * 0.375, d - 61, WHITE, 20).cyl(r * 0.96, r * 0.36, r * 0.5, x, y - r, d - 61, WHITE, 20); };
    { /* main mast */ const d = 40; b.surf(S.plain).box(1, 5.2, 1.3, 0, 25.5, d - 61, WHITE).box(0.6, 1.1, 0.7, 0, 28.5, d - 61, WHITE).surf(S.plain); dome(0, d, 29.55, 0.88);
      for (const [y, l, w] of [[24.6, 2.6, 2.2], [26.5, 2.4, 2]]) { box(w, 0.14, l, 0, y, d - l / 2, WHITE); rail([[w / 2, d], [w / 2, d - l], [-w / 2, d - l], [-w / 2, d]], y, 0.95, 0.8); post(0.22, 0.16, y, y + 1.15, 0, d - l * 0.62, WHITE); } box(3.9, 0.24, 0.3, 0, 25.85, d - 1.7, WHITE, 0.35); box(4.8, 0.26, 0.32, 0, 27.75, d - 1.6, WHITE, -0.2); beam([-4.4, 26.6, d], [4.4, 26.6, d], 0.2, WHITE); both(sd => { beam([sd * 4.2, 26.6, d], [sd * 0.4, 25.3, d], 0.1, WHITE); post(0.05, 0.04, 26.6, 28, sd * 4.3, d, WHITE, 6); box(0.5, 0.05, 0.05, sd * 4.3, 28, d, INK); }); beam([0, 26.6, d], [0, 26.8, d + 3.2], 0.18, WHITE); post(0.05, 0.03, 28.2, 30.6, 0.9, d + 0.5, WHITE, 6); beam([0.9, 28.2, d + 0.5], [0, 28.2, d], 0.09, WHITE); for (const y of [25, 25.8, 27.2]) box(0.34, 0.4, 0.34, 0.65, y, d + 0.4, INK); for (let y = 23.2; y < 28; y += 0.36) box(0.5, 0.05, 0.05, 0, y, d + 0.76, STEEL); }
    { /* the big satellite aerial on its column */ const d = 64.1; b.surf(S.plain).cyl(0.72, 0.8, 3.9, 0, 25, d - 61, WHITE, 20).surf(S.plain).cyl(1, 1, 0.12, 0, 26.95, d - 61, WHITE, 20); dome(0, d, 28.75, 1.18); both(sd => post(0.05, 0.05, 23.1, 27.5, sd * 0.3, d + 1, WHITE, 6)); for (let y = 23.4; y < 27.4; y += 0.4) box(0.6, 0.05, 0.05, 0, y, d + 1, WHITE); dome(1.4, 58.9, 25.05, 0.5); post(0.1, 0.1, 23.1, 24.6, 1.4, 58.9, WHITE, 8); }
    for (const [x, d, y0, h] of [[-4.6, 24.6, RF, 3.4], [-2.2, 26.2, RF, 4.2], [4.8, 24.8, RF, 3.2], [3.6, 30, RF, 5.4], [-5.4, 33, RF, 3.6], [-3.4, 52.2, RF, 4.6], [3, 54.4, RF, 6.6], [-2.2, 58.6, 23.1, 6], [2.4, 48.6, 22.9, 4.4], [-5, 60, RF, 3.6]]) post(0.07, 0.025, y0, y0 + h, x, d, WHITE, 6);
    { /* the frame of the direction finder, a radar and two searchlights over the bridge */ post(0.12, 0.08, RF, 23.6, 0, 27.5, WHITE, 8); b.add(new T.TorusGeometry(0.42, 0.05, 6, 18), WHITE, 0, 24, 27.5 - 61); beam([-1, 24.6, 27.5], [1, 24.6, 27.5], 0.06, WHITE); both(sd => beam([sd * 1, 24.6, 27.5], [sd * 1, 25.1, 27.5], 0.05, WHITE)); post(0.4, 0.3, RF, 21.6, -2.4, 24.6, WHITE); box(3.4, 0.3, 0.42, -2.4, 21.9, 24.6, WHITE, 0.6); }
    for (let i = 0; i < 9; i++) both(sd => box(0.9, 0.5, 0.9, sd * (3.9 + (i % 2) * 0.9), RF + 0.25, 28 + i * 2.1 + (i > 5 ? 20 : 0), '#e2e5e2'));

    /* ---- funnel ---- */
    b.surf(S.plain); profile([[71.2, RF], [76.9, 22.4], [92.8, 22.4], [93.4, RF]], -3.75, 3.75, WHITE);
    { const lo = mirror([[1.5, 77.3], [3.55, 81.4], [3.55, 89.2], [2.5, 92.3]]), hi = mirror([[1.1, 83.1], [2.45, 84.2], [2.45, 88], [1.8, 89.8]]), y0 = 22.4, y1 = 27.3, mix = t => lo.map((p, i) => [lerp(p[0], hi[i][0], t), lerp(p[1], hi[i][1], t)]); shell(lo, y0, hi, y1, INK); fan(hi, y1, '#111315'); shell(mix(0.97), 27.15, mix(1).map(([x, d]) => [x * 1.03, d + Math.sign(d - 86.5) * 0.06]), 27.42, '#0f1113');
      b.surf(S.plain); both(sd => { const q = [at(sd * 3.55, y0, 89.2), at(sd * 2.5, y0, 92.3), at(sd * 1.8, y1, 89.8), at(sd * 2.45, y1, 88)]; for (let k = 0; k < 5; k++) on(b, q, 0.14, 0.8, 0.06 + k * 0.17, 0.18 + k * 0.17, 0.04, '#050607', [sd, 0, 0.6]); });
      for (let k = 0; k <= 12; k++) { const t = k / 12, y = lerp(y0, y1, t), d = lerp(92.3, 89.8, t) + 0.12; box(0.5, 0.05, 0.05, 0, y, d, STEEL); } both(sd => beam([sd * 0.27, y0, 92.44], [sd * 0.27, y1 + 0.6, 89.9], 0.06, STEEL));
      for (const [x, d, r, c] of [[-1.05, 84.7, 0.5, '#1c1a19'], [1.05, 84.7, 0.5, '#1c1a19'], [0, 85.6, 0.46, '#2a1d18'], [-1.1, 86.8, 0.42, '#38231b'], [1.1, 86.8, 0.42, '#38231b'], [0, 87.9, 0.36, '#38231b'], [-0.9, 88.7, 0.24, '#241c19'], [0.9, 88.7, 0.24, '#241c19']]) { const g = new T.CylinderGeometry(r, r, 3.25, 14, 1, true); b.add(g, c, x, 28.6, d + 1 - 61, 0.68).cyl(r * 0.86, r * 0.86, 0.05, x, 29.8, d + 1.98 - 61, '#050505', 14, 0.68); }
      for (const x of [-0.8, 0.8]) b.cyl(0.32, 0.12, 0.8, x, 25.4, 80.5 - 61, '#2b2d2e', 12, -PI / 2);                 // horns
      const X = (y) => lerp(3.55, 2.45, (y - y0) / (y1 - y0)) + 0.06, r = 1.85, cy = 24.75, cd = 85.5;
      const logo = canvasTex(256, 256, (g, w) => { g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 3, 0, 7); g.fillStyle = '#c8202a'; g.fill(); g.fillStyle = '#fff'; g.save(); g.translate(w / 2, w / 2); g.transform(1, 0, -0.12, 1, 0, 0); g.fillRect(-58, -72, 26, 118); g.fillRect(32, -72, 26, 118); g.beginPath(); g.moveTo(-34, 14); g.lineTo(36, -42); g.lineTo(36, -12); g.lineTo(-34, 22); g.fill(); g.restore(); g.lineWidth = 11; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(52, 190); g.quadraticCurveTo(92, 172, 128, 192); g.quadraticCurveTo(168, 212, 208, 178); g.stroke(); });
      both(sd => decal(logo, 1, 1, (u, v) => { const y = cy + (v - 0.5) * 2 * r; return at(sd * X(y), y, cd + (sd > 0 ? 0.5 - u : u - 0.5) * 2 * r); }, sd)); }

    /* ---- lifeboats, two on each side, hanging in their davits over the promenade ---- */
    const boat = (sd, c) => { const X = sd * 8.9, Y = 16, n = 20, m = 14, long = 5.5, P = [], ix = [], wide = s => 1.75 * Math.pow(1 - Math.pow(abs(s), s < 0 ? 2.6 : 4.5), 0.62);
      const loft = (h, pow, col, k) => { const p = [], q = []; for (let i = 0; i <= n; i++) { const s = -cos(i / n * PI) * 0.999; for (let j = 0; j <= m; j++) { const a = j / m * PI, f = v => Math.sign(v) * Math.pow(abs(v), pow); p.push(...at(X + f(cos(a)) * wide(s) * k, Y + h(s) * f(sin(a)), c + s * long * k)); if (i && j) { const o = i * (m + 1) + j; q.push(o - m - 2, o - 1, o, o - m - 2, o, o - m - 1); } } }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); if (h(0) < 0) for (let i = 0; i < q.length; i += 3) [q[i + 1], q[i + 2]] = [q[i + 2], q[i + 1]]; g.setIndex(q); g.computeVertexNormals(); const N = g.attributes.normal, mid = n / 2 * (m + 1) + m / 2; if (N.getY(mid) * h(0) < 0) { for (let i = 0; i < q.length; i += 3) [q[i + 1], q[i + 2]] = [q[i + 2], q[i + 1]]; g.setIndex(q); g.computeVertexNormals(); } b.add(g, col); };
      b.surf(S.plain); loft(s => -1.75 * (1 - 0.42 * Math.pow(abs(s), 3)), 0.8, '#d14a17', 1); loft(s => 1.35 * Math.pow(1 - Math.pow(abs(s), 4), 0.5), 0.6, ORANGE, 0.97);
      for (const o of SIDES) for (let i = 0; i < 18; i++) { const s = -0.96 + i * 0.1067, t = s + 0.1067, p = (v, y) => [X + o * (wide(v) + 0.03), Y + y, c + v * long]; beam(p(s, 0), p(t, 0), 0.13, '#efe3cf'); if (i % 2) { const z = p((s + t) / 2, -0.55); beam(p(s, -0.12), z, 0.035, '#efe3cf'); beam(z, p(t, -0.12), 0.035, '#efe3cf'); } }
      box(1.5, 0.75, 1.5, X, 17.5, c + 3.5, ORANGE); box(1.54, 0.3, 1.2, X, 17.6, c + 3.5, DARK); box(1.2, 0.3, 1.54, X, 17.6, c + 3.5, DARK); for (const o of [-3.4, -1.6, 0.2, 2]) { const e = 1 - Math.pow(abs(o / 5.35), 4), W = 1.7 * Math.pow(1 - Math.pow(abs(o / 5.5), o < 0 ? 2.6 : 4.5), 0.62); for (const g of SIDES) { beam([X, Y + 1.33 * Math.sqrt(e), c + o], [X + g * W * 0.8, Y + 1.19 * Math.sqrt(e), c + o], 0.07, '#b9441a'); beam([X + g * W * 0.8, Y + 1.19 * Math.sqrt(e), c + o], [X + g * W * 0.985, Y + 0.5, c + o], 0.07, '#b9441a'); } } b.cyl(0.4, 0.4, 0.3, X, 14.7, c + 5.1 - 61, '#2a2d2e', 14, PI / 2);
      for (const e of [-1, 1]) { const z = c + e * 4.6, A = [[7.3, PR], [7.3, 17], [7.9, 18.5], [9.1, 18.9]]; b.surf(S.plain); for (const o of [-0.3, 0.3]) for (let i = 1; i < A.length; i++) beam([sd * A[i - 1][0], A[i - 1][1], z + o], [sd * A[i][0], A[i][1], z + o], 0.26, WHITE); box(1.5, 0.55, 1.2, sd * 8.3, 18.75, z, WHITE); box(0.8, 1.1, 1.3, sd * 7.5, 12.2, z, '#dfe2df'); b.surf(S.plain); for (const o of [-0.15, 0.15]) beam([X + o, 18.7, z], [X + o, 17, z], 0.05, INK); box(0.35, 0.45, 0.35, X, 17.2, z, '#c99a2c'); } };
    both(sd => { boat(sd, 60.1); boat(sd, 72.6);
      /* the fast rescue boat in its recess, with its crane, and barrels with life rafts */
      const X = sd * 7.9, c = 44; b.surf(S.plain); { const P = [], F = [[-3.5, 0.95, 0], [1.4, 1, 0], [2.7, 0.62, 0.25], [3.5, 0.06, 0.55]]; const lo = [[-3.4, 0.55], [1.4, 0.6], [2.6, 0.3], [3.1, 0.03]]; for (const e of SIDES) for (let i = 1; i < 4; i++) { const p = k => at(X + e * F[k][1], 14.5 + F[k][2], c - F[k][0]), q = k => at(X + e * lo[k][1], 13.6 + F[k][2] * 0.6, c - lo[k][0]); face(b, [q(i - 1), q(i), p(i), p(i - 1)], ORANGE, [e, -0.4, 0]); beam([X + e * F[i - 1][1], 14.55 + F[i - 1][2], c - F[i - 1][0]], [X + e * F[i][1], 14.55 + F[i][2], c - F[i][0]], 0.34, '#d14a17'); } face(b, [at(X - 0.95, 14.5, c + 3.5), at(X + 0.95, 14.5, c + 3.5), at(X + 0.55, 13.6, c + 3.4), at(X - 0.55, 13.6, c + 3.4)], ORANGE, [0, 0, 1]); face(b, [at(X - 0.9, 14.3, c + 3.4), at(X + 0.9, 14.3, c + 3.4), at(X + 0.95, 14.3, c - 1.4), at(X - 0.95, 14.3, c - 1.4)], '#4a4e50', [0, 1, 0]); box(0.8, 0.9, 0.9, X, 14.9, c + 0.6, '#dfe2df'); box(0.7, 0.9, 0.5, X, 14.7, c + 3.3, '#2a2d2e'); beam([X - 0.8, 14.5, c + 2.6], [X - 0.8, 15.8, c + 2.6], 0.08, ORANGE); beam([X + 0.8, 14.5, c + 2.6], [X + 0.8, 15.8, c + 2.6], 0.08, ORANGE); box(1.7, 0.1, 0.6, X, 15.8, c + 2.6, ORANGE); }
      b.surf(S.plain); post(0.42, 0.34, PR, 15.8, sd * 6.7, 46, WHITE); beam([sd * 6.7, 15.6, 46], [sd * 7.9, 17.1, 44.2], 0.5, WHITE); b.surf(S.plain); beam([X, 17, 44.2], [X, 15, 44.2], 0.05, INK); for (const d of [42, 45.6]) both(o => beam([sd * 7.9 + o * 0.7, PR, d], [sd * 7.9 + o * 0.4, 13.7, d], 0.16, WHITE));
      for (let i = 0; i < 3; i++) b.cyl(0.42, 0.42, 1.3, sd * 8.5, 12.1, 49 + i * 1.5 - 61, WHITE, 14, PI / 2).cyl(0.44, 0.44, 0.08, sd * 8.5, 12.1, 49 + i * 1.5 - 61, STEEL, 14, PI / 2); });

    /* ---- the after decks: open terraces in steps, each with its rail ---- */
    const tier = (P, y, h = 0.32) => { b.surf(S.plain); shell(mirror(P), y - h, mirror(P), y, WHITE); fan(mirror(P), y, GREEN); fan(mirror(P), y - h, '#cfdcd4', -1); b.surf(S.plain); };
    const T7 = [[8.6, 108.8], [8.8, 114.4], [6.4, 117]], T8 = [[8.1, 104], [8.1, 111.6], [6, 114]], TR = [[5.9, 79.2], [5.9, 106.2]];
    b.surf(S.plain); block(mirror([[5.4, 79.4], [5.4, 102.6]]), D8, RF - 0.3, WHITE); b.surf(S.plain); tier(T7, D7); tier(T8, D8); tier(TR, RF);
    const stern3 = (P, y) => rail([...P.slice(0, 3), ...P.slice(0, 3).reverse().map(([x, d]) => [-x, d])], y, 1.1, 0.9);
    stern3([[8.7, 110.8], ...T7.slice(1)], D7); stern3([[8, 106.4], ...T8.slice(1)], D8); stern3([[9.25, AFT], [9.15, 117], [6.75, 119.75]], PR); rail(mirror([[5.8, 93.6], [5.8, 106.1]]), RF, 1.05, 1.4); both(sd => rail([[sd * 5.8, 79.4], [sd * 5.8, 93.6]], RF, 1.05, 1.5));
    both(sd => { for (const [x, d, y0, y1] of [[7.6, 115, PR, D7], [8.3, 112.6, PR, D7], [7, 112.4, D7, D8], [5.6, 104.6, D8, RF], [4, 116.4, PR, D7]]) post(0.1, 0.1, y0, y1 - 0.3, sd * x, d, WHITE, 8);
      for (const [x, y, d] of [[2.2, 12.75, 110.84], [2.2, 15.65, 110.84], [2, 18.45, 102.64]]) { box(1, 2, 0.08, sd * x, y, d, SHADE); b.cyl(0.18, 0.18, 0.04, sd * x, y + 0.45, d + 0.05 - 61, DARK, 10, PI / 2); } for (const y of [13.3, 16.2]) box(1.3, 0.9, 0.08, sd * 3.9, y, 110.84, DARK);
      for (const y of [D7 - 0.38, D8 - 0.38]) for (const d of [111.8, 114]) face(lit, [[-0.5, 0], [0.5, 0], [0.5, 0.18], [-0.5, 0.18]].map(([o, q]) => at(sd * (4.4 + o), y, d + q)), '#fff', [0, -1, 0]);
      b.add(new T.TorusGeometry(0.36, 0.1, 8, 18), ORANGE, sd * 5.2, 13.2, 110.98 - 61).add(new T.TorusGeometry(0.36, 0.1, 8, 18), ORANGE, sd * 5, 18.8, 102.75 - 61);
    });
    for (const [y, d, n] of [[D8, 107.4, 5], [D8, 109.6, 5], [D7, 113.2, 4], [PR, 116.8, 4]]) for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 2.3 + R() * 0.4, c = R() < 0.7 ? '#4f9ccb' : '#e9ebe8'; box(0.6, 0.08, 0.9, x, y + 0.42, d, c); box(0.6, 0.7, 0.08, x, y + 0.75, d + 0.5, c, 0, -0.35); for (const o of [-0.27, 0.27]) box(0.05, 0.42, 0.8, x + o, y + 0.21, d, WHITE); }      // deck chairs
    /* glass screens round the sun deck: real glass, in white frames */
    both(sd => { const x = sd * 7.95, d0 = 79.5, d1 = 103.7; box(0.12, 0.85, d1 - d0 + 1.4, x, D8 + 0.42, (d0 + d1) / 2 + 0.6, WHITE); face(pane, [at(x, 18.2, d0), at(x, 18.2, d1), at(x, 20, d1), at(x, 20, d0)], '#fff', [sd, 0, 0]); box(0.16, 0.12, d1 - d0 + 0.2, x, 20.05, (d0 + d1) / 2, WHITE); for (let i = 0; i <= 16; i++) box(0.12, 1.85, 0.1, x, 19.1, lerp(d0, d1, i / 16), WHITE); profile([[103.7, 18.2], [103.7, 20.1], [105.5, 18.7], [105.5, 18.2]], x - 0.06, x + 0.06, WHITE); face(pane, [at(x, 18.7, 106.3), at(x, 18.7, 110.6), at(x, 18.5, 111.4), at(x, D8, 111.4), at(x, D8, 106.3)], '#fff', [sd, 0, 0]); for (let d = 80.6; d < 102; d += 2.5) { face(lit, [at(sd * 5.44, 18, d), at(sd * 5.44, 18, d + 1.7), at(sd * 5.44, 19.5, d + 1.7), at(sd * 5.44, 19.5, d)], '#fff', [sd, 0, 0]); } });

    /* ---- the stern: white dining room with chamfered corners, over the open mooring deck ---- */
    const DR = mirror([[half(AFT, 9) , AFT - 0.05], [9.4, 117], [6.8, 119.8]]); b.surf(S.plain); shell(DR, RD, DR, PR, WHITE); fan(DR, RD, '#d9dcd6', -1); const IN = mirror([[8.2, AFT], [8.1, 113.6], [6, 116]]); shell(IN, 5.8, IN, RD, '#c9c6b4'); { const P = [[half(AFT, 6) - 0.05, AFT - 0.3], [half(118, 6) - 0.02, 120.35], [6.4, 121.05], [3.2, 121.6]]; fan(mirror(P), 5.9, GREEN); }
    b.surf(S.plain); shell(DR.map(([x, d]) => [x * 1.004, d + 0.03]), RD - 0.32, DR.map(([x, d]) => [x * 1.004, d + 0.03]), RD, RED); both(sd => { for (const [x, d] of [[9.2, AFT + 0.2], [9.15, 117], [6.75, 119.7], [2.4, 119.7]]) box(0.5, 1.9, 0.5, sd * (x - 0.1), 7.2, d - 0.1, RED);
      const q = [at(sd * 9.4, RD, 117), at(sd * 6.8, RD, 119.8), at(sd * 6.8, PR, 119.8), at(sd * 9.4, PR, 117)]; { const [o, c] = glass(); on(o, q, 0.33, 0.48, 0.22, 0.62, 0.03, c, [sd, 0, 1]); on(o, q, 0.52, 0.67, 0.22, 0.62, 0.03, c, [sd, 0, 1]); } { const [o, c] = glass(); for (const u of [113.3, 114, 114.7, 115.4]) face(o, [at(sd * 9.48, 8.95, u), at(sd * 9.48, 8.95, u + 0.58), at(sd * 9.48, 10.4, u + 0.58), at(sd * 9.48, 10.4, u)], c, [sd, 0, 0]); }
      for (const d of [113.8, 115.4]) face(lit, [at(sd * 7 - 0.7, RD - 0.03, d), at(sd * 7 + 0.7, RD - 0.03, d), at(sd * 7 + 0.7, RD - 0.03, d + 0.25), at(sd * 7 - 0.7, RD - 0.03, d + 0.25)], '#fff', [0, -1, 0]); for (const x of [1.4, 4.2]) face(lit, [at(sd * x - 0.7, RD - 0.03, 117.4), at(sd * x + 0.7, RD - 0.03, 117.4), at(sd * x + 0.7, RD - 0.03, 117.65), at(sd * x - 0.7, RD - 0.03, 117.65)], '#fff', [0, -1, 0]);
      b.cyl(0.55, 0.55, 1.5, sd * 5, 6.6, 117.6 - 61, '#5e6a6a', 14, 0, PI / 2); box(1.7, 0.18, 0.06, sd * 4.6, 5.62, stern(5) + 1.15, '#e8dfae'); box(1, 0.18, 0.06, sd * 2.2, 5.62, stern(5) + 1.36, '#e8dfae'); });
    for (const x of [-5.2, -2.6, 0, 2.6, 5.2]) { const [o, c] = glass(); for (const e of [-0.36, 0.36]) face(o, [at(x + e - 0.31, 9.05, 119.83), at(x + e + 0.31, 9.05, 119.83), at(x + e + 0.31, 10.45, 119.83), at(x + e - 0.31, 10.45, 119.83)], c, [0, 0, 1]); }
    b.cyl(0.5, 0.5, 0.14, 0, 6.2, stern(6) + 1.42 - 61, '#3a3d3e', 16, PI / 2).cyl(0.32, 0.32, 0.16, 0, 6.2, stern(6) + 1.42 - 61, '#07090b', 16, PI / 2);
    { /* the flag on its slanting staff */ beam([0, PR, 119.6], [0, PR + 5.4, 121.2], 0.1, WHITE); const f = canvasTex(176, 128, (g, w, h) => { g.fillStyle = '#ba0c2f'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(48, 0, 32, h); g.fillRect(0, 48, w, 32); g.fillStyle = '#00205b'; g.fillRect(56, 0, 16, h); g.fillRect(0, 56, w, 16); }); const m = decal(f, 10, 1, (u, v) => at(sin(u * 7) * 0.22 * u, PR + 3.5 + v * 1.65 - u * 0.25, 120.7 + v * 0.45 + u * 2.3), 1); m.castShadow = true; }

    /* ---- at the quay: the cargo door stands open with its ramp down, and the gangway is out ---- */
    if (sailing) { for (const [d0, d1, y0, y1] of [[63.4, 73.9, 0.9, 10.3], [42.4, 45, 5.6, RD - 0.1]]) { const q = (d, y) => skin(-1, d, y, 0.02), run = (a, c) => b.beam(a, c, 0.09, '#0c0e11'); for (const d of [d0, d1]) for (const [a, c] of [[y0, 4], [4, 9.6], [9.6, y1]]) if (min(c, y1) > max(a, y0)) run(q(d, max(a, y0)), q(d, min(c, y1))); for (const y of [y0, y1]) run(q(d0, y), q(d1, y)); } }
    else { const f = (d, y, o) => skin(-1, d, y, o), P = (d0, d1, y0, y1, o, c, B_ = b) => face(B_, [f(d0, y0, o), f(d1, y0, o), f(d1, y1, o), f(d0, y1, o)], c, [-1, 0, 0]); P(63.4, 73.9, 4.2, 10.4, 0.05, '#8f8a63'); P(64.2, 73.1, 4.3, 10.1, 0.08, '#24251f'); P(66.4, 66.8, 4.3, 10.1, 0.1, '#bdb98f'); P(70.4, 70.8, 4.3, 10.1, 0.1, '#bdb98f'); for (const d of [65, 68, 71.4]) P(d, d + 1, 9.5, 9.7, 0.12, '#fff', lit); P(63.4, 73.9, 0.7, 4.1, 0.05, '#101215');
      b.surf(S.plain); face(b, [at(-9.7, 10.5, 63.6), at(-9.7, 10.5, 73.7), at(-14, 11.1, 73.7), at(-14, 11.1, 63.6)], RED, [0, 1, 0]); box(4.3, 0.35, 10.1, -11.85, 10.62, 68.65, '#6b6e6c', 0, 0, -0.138); box(0.12, 0.5, 10.1, -14, 11, 68.65, RED); box(1.5, 0.5, 10.14, -10.5, 10.45, 68.65, WHITE, 0, 0, -0.138); b.surf(S.plain); for (const d of [64, 73.3]) beam([-9.7, 7.4, d], [-13.4, 10.9, d], 0.14, STEEL);
      b.surf(S.plain); box(6.6, 0.28, 8.6, -12.9, 4.32, 68.6, '#22282a', 0, 0, 0.03); for (const d of [64.4, 72.8]) box(6.6, 0.35, 0.22, -12.9, 4.62, d, '#1f4a3c', 0, 0, 0.03); b.surf(S.plain); for (const d of [64.5, 72.7]) beam([-9.7, 8.6, d], [-14.8, 4.6, d], 0.06, INK);
      P(42.4, 45, 5.5, RD, 0.05, '#1b1d1e'); const a = [-9.7, 6, 43.7], z = [-15.6, 4.3, 43.7]; b.surf(S.plain); for (const o of [-0.65, 0.65]) beam([a[0], a[1], a[2] + o], [z[0], z[1], z[2] + o], 0.3, RED); box(6.1, 0.08, 1.2, -12.65, 5.22, 43.7, '#a9adab', 0, 0, 0.28); b.surf(S.plain); for (const o of [-0.68, 0.68]) { for (const h of [0.55, 1.05]) beam([a[0], a[1] + h, a[2] + o], [z[0], z[1] + h, z[2] + o], 0.07, WHITE); for (let k = 0; k <= 5; k++) { const t = k / 5; box(0.06, 1.05, 0.06, lerp(a[0], z[0], t), lerp(a[1], z[1], t) + 0.52, a[2] + o, WHITE); } } }

    /* ---- lettering ---- */
    function decal(tex, nu, nv, f, sd, k = {}) {
      const p = [], uv = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i / nu, j / nv)); uv.push(i / nu, j / nv); if (i && j) { const o = j * (nu + 1) + i, a = o - nu - 2, c = o - nu - 1, d = o - 1; ix.push(a, c, o, a, o, d); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
      const m = new T.Mesh(g, Mat.lit(new T.MeshLambertMaterial({ map: tex, transparent: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, ...k }))); m.receiveShadow = true; G.add(m); return m;
    }
    const word = (t, w, h, size, col, back, font = '700') => canvasTex(w, h, g => { if (back) { g.fillStyle = back; g.fillRect(0, 0, w, h); } g.fillStyle = col; g.font = `${font} ${size}px "Barlow", "DIN Alternate", "Arial Narrow", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const m = g.measureText(t).width; g.translate(w / 2, h / 2 + size * 0.04); g.scale(min(1, w * 0.97 / m) * (m < w * 0.9 ? w * 0.95 / m : 1), 1); g.fillText(t, 0, 0); });
    const big = word('HURTIGRUTEN', 1024, 128, 160, '#f6f6f2'), name = word('NORDLYS', 512, 128, 150, '#f3eee0', null, 'italic 600'), sign = word('NORDLYS', 512, 128, 128, '#1b1e21', '#f6f3e6', '600'), home = word('NORDLYS', 512, 128, 150, '#f3eee0', null, '600'), town = word('TROMSØ', 256, 64, 76, '#f3eee0', null, '600');
    both(sd => { const along = (tex, d0, d1, y0, y1, n) => decal(tex, n, 2, (u, v) => skin(sd, sd > 0 ? lerp(d1, d0, u) : lerp(d0, d1, u), lerp(y0, y1, v), 0.05), sd); along(big, 92.4, 107.6, 3.2, 5.15, 12); along(name, 7.4, 12.2, 6.3, 7.6, 10);
      box(0.35, 1.45, 5.4, sd * 6.78, 20.92, 53.1, '#f6f3e6'); decal(sign, 1, 1, (u, v) => at(sd * 7, 20.25 + v * 1.35, sd > 0 ? 55.7 - u * 5.2 : 50.5 + u * 5.2), sd); for (const d of [51, 55]) beam([sd * 6.9, 21, d], [sd * 5.4, RF, d], 0.08, WHITE); });
    decal(home, 8, 1, (u, v) => { const x = (u - 0.5) * 5.4, y = 3.75 + v * 1.25; return at(x, y, stern(y) + 1.4 * (1 - (x / half(118, y)) ** 2) + 0.07); }, 1); decal(town, 4, 1, (u, v) => { const x = (u - 0.5) * 2.7, y = 2.75 + v * 0.65; return at(x, y, stern(y) + 1.4 * (1 - (x / half(118, y)) ** 2) + 0.07); }, 1);

    paint ||= Mat.lit(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), true, SKIN); { const m = new T.Mesh(b.geometry(), paint); m.castShadow = m.receiveShadow = true; G.add(m); }
    const gm = Mat.lit(new T.MeshLambertMaterial({ color: '#33424a', emissive: '#ffcd86', emissiveIntensity: 0, side: T.DoubleSide }), true, SKIN); glow.mats.push(gm); G.add(new T.Mesh(lit.geometry(), gm));
    G.add(new T.Mesh(pane.geometry(), Mat.lit(new T.MeshLambertMaterial({ color: '#a9c0c6', transparent: true, opacity: 0.38, side: T.DoubleSide, depthWrite: false }))));
    return G;
  }
  /* lamps that shine at night: on the decks, by the gangway and in the masts [x, y, d, size, colour, reach] */
  const LAMPS = [[-11, 9.4, 68.6, 6, '#ffe2ae', 32], [-10.6, 9, 43.7, 4, '#ffe2ae'], [0, 13.7, 116, 5, '#ffdf9e', 26], [0, 16.6, 113, 5, '#ffdf9e'], [-4, 7.7, 118, 4, '#ffeec4'], [4, 7.7, 118, 4, '#ffeec4'], [8.6, 14.2, 66, 4, '#ffe2ae', 26], [8.6, 14.2, 88, 4, '#ffe2ae', 26], [8.6, 14.2, 98, 4, '#ffe2ae'], [8.6, 14.2, 30, 4, '#ffe2ae', 24], [-8.6, 14.2, 88, 4, '#ffe2ae'], [3.9, 24.2, 80.5, 4, '#fff1d6'], [-3.9, 24.2, 80.5, 4, '#fff1d6'], [0, 13.6, 1.7, 3, '#fff1d6']].map(([x, y, d, s, c, r]) => ({ p: at(x, y, d), s, c, ...(r ? { r, k: 0.8 } : {}) }));
  /* under way: no lamps by the open doors, but red to port, green to starboard and white in the masts and astern */
  const SAILING = [...LAMPS.slice(2), ...[[-10.3, 14.4, 19.4, 5, '#ff3a2c'], [10.3, 14.4, 19.4, 5, '#3dff9a'], [0, 30.7, 40, 6, '#fff1d6'], [0, 11, 120.2, 5, '#fff1d6']].map(([x, y, d, s, c]) => ({ p: at(x, y, d), s, c }))];
  window.Nordlys = { build, LAMPS, SAILING, SKIN };
})();
