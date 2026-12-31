/* Trondheim port: sky, water, weather and lights. The town itself is built by nidaros.js. */
(function () {
  'use strict';
  const T = THREE, { Builder, rng } = Models;

  const SKIES = {
    golden: { top: '#3f78a6', mid: '#e3b98c', low: '#ffd9a0', sun: '#ffb765', dir: [-0.85, 0.27, -0.12], light: 3.6, hemi: 2.3, ground: '#8d7a62', deep: '#0c4048', fog: 0.0003, night: 0.25, clouds: 0.7 },
    fjord: { top: '#2a6bb0', mid: '#93c6e2', low: '#e2eeee', sun: '#fff0d8', dir: [-0.62, 0.5, 0.2], light: 3.1, hemi: 1.6, ground: '#87907a', deep: '#0b3d55', fog: 0.000075, night: 0, clouds: 0.55 },
    midsummer: { top: '#42699c', mid: '#d8a995', low: '#ffd296', sun: '#ffb068', dir: [-0.6, 0.17, -0.72], light: 3.3, hemi: 2.3, ground: '#84757a', deep: '#12384c', fog: 0.0001, night: 0.3, clouds: 0.8 },
    aurora: { top: '#050a1a', mid: '#122440', low: '#2b3f58', sun: '#b4c6e6', dir: [0.45, 0.5, -0.6], light: 0.7, hemi: 1.35, ground: '#48566a', deep: '#0a2433', fog: 0.00011, night: 1, clouds: 0.12, stars: 1, pools: 1.35, snow: 1, aurora: 1 },
  };

  /* the four times of day for exploring; the night is `aurora` */
  Object.assign(SKIES, {
    sunrise: { top: '#3b78b0', mid: '#b9cfd6', low: '#ffe3bd', sun: '#ffdca8', dir: [0.84, 0.3, 0.2], light: 3.1, hemi: 1.7, ground: '#8a8f7c', deep: '#0a4d55', fog: 0.0001, night: 0, clouds: 0.6 },
    midday: { ...SKIES.fjord, dir: [0.12, 0.86, 0.5], light: 3.4 },
    sunset: { ...SKIES.golden, dir: [-0.84, 0.2, -0.3], fog: 0.0001, night: 0.4, low: '#ffcf94' },
  });
  /** `midday+fog` or `aurora+storm`: the light of the hour, seen through the weather. */
  function skyOf(id) {
    const [hour, weather] = id.split('+'), s = SKIES[hour]; if (!weather) return s;
    const b = { sunrise: 0.86, midday: 1, sunset: 0.6, aurora: 0.13 }[hour] ?? 1, mixed = (c, grey, k) => new T.Color(grey).multiplyScalar(b).lerp(new T.Color(c), 1 - k), dim = { ...s, stars: 0, aurora: 0, pools: s.pools ?? s.night * 0.7 };
    if (weather === 'fog') return { ...dim, top: mixed(s.top, '#aebabd', 0.92), mid: mixed(s.mid, '#b9c2c2', 0.9), low: mixed(s.low, '#bcc4c2', 0.86), sun: mixed(s.sun, '#e9e6da', 0.5), deep: mixed(s.deep, '#4c5a57', 0.8), light: s.light * 0.3, hemi: s.hemi * 1.35, fog: 0.0021, clouds: 0, night: Math.max(s.night, 0.45) };
    if (weather === 'thick') { const wall = mixed(s.mid, '#b4bcbc', 0.96); return { ...dim, top: wall, mid: wall, low: wall, sun: new T.Color(0), deep: mixed(s.deep, '#5d6a68', 0.85), light: s.light * 0.12, hemi: s.hemi * 1.45, fog: 0.0105, clouds: 0, night: Math.max(s.night, 0.6) }; }      // nothing is left to see beyond 200 metres; no glow of the sun either, or the hills would stand out against it
    return { ...dim, top: mixed(s.top, '#4a565f', 0.93), mid: mixed(s.mid, '#6f7c84', 0.92), low: mixed(s.low, '#8d999d', 0.88), sun: mixed(s.sun, '#8f9a9f', 0.9), deep: mixed(s.deep, '#1f3a42', 0.85), light: s.light * 0.24, hemi: s.hemi * 1.15, fog: 0.00042, clouds: 1, night: Math.max(s.night, 0.5), storm: b };
  }

  /* Swell. The same sum of sines moves the water in the shader and the ships in script; it rolls in from the fjord, towards the south. It dies out towards the harbour. */
  const SWELL = [[0.012, 0.045, 0.62, 0.5], [-0.03, 0.068, 0.83, 0.3], [0.09, 0.1, 1.15, 0.16]];
  const F4 = n => n.toFixed(4), SHORE = { x: -3600, z: -4400, w: 6800, h: 7200, s: 40 };
  const WAVE_GLSL = `uniform float uSwell,uShoreOn;uniform vec2 uSea;uniform sampler2D uShore;float opens(float z){float k=clamp((z-uSea.x)/(uSea.y-uSea.x),0.,1.);return k*k*(3.-2.*k);}
    float swellAmp(vec2 p){float k=mix(.12,1.,opens(p.y));if(uShoreOn>.5)k=min(k,texture2D(uShore,(p-vec2(${F4(SHORE.x)},${F4(SHORE.z)}))/vec2(${F4(SHORE.w)},${F4(SHORE.h)})).r);return uSwell*k;}      // big seas die down where the land is near
    float wave(vec2 p,float t){return swellAmp(p)*(${SWELL.map(([x, z, w, a]) => `${F4(a)}*sin(dot(p,vec2(${F4(x)},${F4(z)}))-t*${F4(w)})`).join('+')});}
    vec2 waveSlope(vec2 p,float t){return swellAmp(p)*(${SWELL.map(([x, z, w, a]) => `vec2(${F4(x * a)},${F4(z * a)})*cos(dot(p,vec2(${F4(x)},${F4(z)}))-t*${F4(w)})`).join('+')});}`;

  const SKY_GLSL = `
    uniform vec3 uTop,uMid,uLow,uSun,uSunDir; uniform float uClouds,uTime;
    float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+vec2(17.,9.);a*=.5;}return s;}
    vec3 skyBase(vec3 d){float y=max(d.y,0.);vec3 c=mix(uLow,uMid,smoothstep(0.,.16,y));c=mix(c,uTop,smoothstep(.1,.62,y));
      float s=max(dot(d,uSunDir),0.);c+=uSun*(pow(s,6.)*.16+pow(s,60.)*.3);return c;}`;

  function normalTexture() {                                 // tileable ripples from a sum of periodic waves
    const N = 256, R = rng(3), waves = [];
    for (let i = 0; i < 46; i++) { const a = R() * 6.283, k = 2 + R() ** 1.7 * 22; const kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k); const m = Math.hypot(kx, ky) || 1; waves.push([kx, ky, R() * 6.283, 1 / m ** 1.15]); }
    const d = new Uint8Array(N * N * 4), f = 6.28318 / N;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let gx = 0, gy = 0;
      for (const [kx, ky, p, a] of waves) { const c = Math.cos((kx * x + ky * y) * f + p) * a; gx += kx * c; gy += ky * c; }
      const o = (y * N + x) * 4, s = 0.11; d[o] = 128 + Math.max(-1, Math.min(1, gx * s)) * 127; d[o + 1] = 128 + Math.max(-1, Math.min(1, gy * s)) * 127; d[o + 2] = 255; d[o + 3] = 255;
    }
    const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  }

  /** A colour as the screen shows it. Fog on houses and ships is painted on at the very end, so in thick fog it needs the finished colour of the sky, or they stand out darker. */
  function shown(c) {
    const mul = (m, v) => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), k = 1.05 / 0.6;
    const v = mul([[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]], [c.r * k, c.g * k, c.b * k]).map(x => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081));
    return new T.Color(...mul([[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]], v).map(x => Math.min(1, Math.max(0, x))));
  }

  function create(scene, renderer, extraLamps) {
    const W = { scene, U: { uFog: { value: 0 }, uTop: { value: new T.Color() }, uMid: { value: new T.Color() }, uLow: { value: new T.Color() }, uSun: { value: new T.Color() }, uSunDir: { value: new T.Vector3() }, uClouds: { value: 0 }, uStars: { value: 0 }, uAurora: { value: 0 }, uSwell: { value: 0 }, uSea: { value: new T.Vector2(560, 900) }, uShore: { value: null }, uShoreOn: { value: 0 }, uTime: { value: 0 } } };
    const hidden = W.noReflect = [];
    W.wave = (x, z, t) => { let h = 0; for (const [kx, kz, w, a] of SWELL) h += a * Math.sin(kx * x + kz * z - w * t); return h * W.U.uSwell.value * Math.min(0.12 + 0.88 * ss(W.U.uSea.value.x, W.U.uSea.value.y, z), W.U.uShoreOn.value ? lee(x, z) : 1); };
    const lee = (x, z) => { const M = W.shoreMap, u = Math.max(0, Math.min(M.nx - 1.001, (x - SHORE.x) / SHORE.s - 0.5)), v = Math.max(0, Math.min(M.nz - 1.001, (z - SHORE.z) / SHORE.s - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, c = v - j, g = (p, q) => M.d[(q * M.nx + p) * 4] / 255; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - c) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * c; };

    /* sky */
    const sky = new T.Mesh(new T.SphereGeometry(100, 40, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, uniforms: W.U,
      vertexShader: `varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
      fragmentShader: SKY_GLSL + `varying vec3 d;uniform float uStars,uAurora;
        vec3 aurora(vec3 v){vec3 s=vec3(0.);for(int i=0;i<16;i++){float h=1.+float(i)*.075;vec2 p=v.xz/(v.y+.16)*h;float t=uTime*.012;   // curtains, stacked from the green foot to the violet top
          float w=p.y*.8+sin(p.x*.62+t*3.)*.75+(vn(p*.55+t)-.5)*2.4,b=abs(fract(w*.42)-.5)*2.,ray=.55+.45*vn(vec2(p.x*5.5+p.y*2.,t*7.));
          float a=smoothstep(.2,.0,b)*ray*smoothstep(.3,.62,vn(p*.3-t*1.4+4.));float k=float(i)/15.;s+=mix(vec3(.08,.95,.42),vec3(.38,.16,.72),smoothstep(.25,1.,k))*a*(1.-k*.75);}
          return s*.13*smoothstep(.06,.24,v.y);}
        void main(){vec3 v=normalize(d);vec3 c=skyBase(v);
        if(uStars>0.&&v.y>.03){vec2 g=vec2(atan(v.x,v.z)*70.*sqrt(1.-v.y*v.y*.8),v.y*80.),i=floor(g);float r=h21(i);vec2 o=vec2(h21(i+3.),h21(i+7.))*.6+.2;c+=uStars*step(.86,r)*smoothstep(.13,.0,length(g-i-o))*(r-.8)*5.*smoothstep(.03,.3,v.y);}
        if(uAurora>0.&&v.y>.05)c+=aurora(v)*uAurora;
        if(v.y>.01){vec2 p=v.xz/(v.y+.14)*1.5+uTime*.004;float n=fbm(p)+.25*fbm(p*3.1);float m=smoothstep(.56,.95,n)*smoothstep(.01,.2,v.y)*uClouds;
          float e=smoothstep(.56,.95,fbm(p+uSunDir.xz*.12)+.25*fbm(p*3.1));vec3 lit=mix(uLow*1.08,uSun,.35);c=mix(c,mix(lit,uMid*.72,e*.55),m*.9);}
        float s=dot(v,uSunDir);c+=uSun*smoothstep(.9993,.9997,s)*4.*step(.01,uClouds);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

    /* light */
    const hemi = new T.HemisphereLight(), sun = new T.DirectionalLight();
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
    Object.assign(sun.shadow.camera, { left: -260, right: 260, top: 260, bottom: -260, near: 50, far: 1500 });
    scene.add(hemi, sun, sun.target); scene.fog = new T.FogExp2('#fff', 0.0002);

    /* water, with a mirrored render of the scene */
    const rt = new T.WebGLRenderTarget(1024, 512, { type: T.HalfFloatType }), mirror = new T.PerspectiveCamera(), texM = new T.Matrix4();
    const wu = { ...W.U, uDeep: { value: new T.Color() }, uN: { value: normalTexture() }, uR: { value: rt.texture }, uM: { value: texM }, uMirror: { value: 1 }, uFogC: { value: new T.Color() }, uChop: { value: 1 }, uFoam: { value: 0.3 } };
    const rings = 110, segs = 256, wp = [], wi = [];              // disc that follows the camera, finer close by
    for (let i = 0; i <= rings; i++) for (let j = 0; j < segs; j++) { const r = i ? 3 * Math.pow(4000, i / rings) : 0, a = j / segs * 6.28318; wp.push(Math.cos(a) * r, 0, Math.sin(a) * r); if (i < rings) { const p = i * segs + j, q = i * segs + (j + 1) % segs; wi.push(p, q, p + segs, q, q + segs, p + segs); } }
    const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wp, 3)); wg.setIndex(wi);
    const water = new T.Mesh(wg, new T.ShaderMaterial({ uniforms: wu,
      vertexShader: WAVE_GLSL + `uniform mat4 uM;uniform float uTime;varying vec3 w;varying vec4 q;void main(){vec4 p=modelMatrix*vec4(position,1.);p.y+=wave(p.xz,uTime)*(1.-smoothstep(800.,2200.,length(position.xz)));w=p.xyz;q=uM*p;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader: SKY_GLSL + WAVE_GLSL + `uniform sampler2D uN,uR;uniform vec3 uDeep,uFogC;uniform float uMirror,uFog,uChop,uFoam;varying vec3 w;varying vec4 q;
        void main(){vec3 V=cameraPosition-w;float D=length(V);V/=D;float t=uTime;
          float open=opens(w.z);float amp=mix(.5,1.15,open)*uChop;
          vec2 a=texture2D(uN,w.xz/61.+vec2(.017,.011)*t).xy+texture2D(uN,w.zx/37.-vec2(.02,.014)*t).xy-1.;
          vec2 b=texture2D(uN,w.xz/211.+vec2(.004,-.007)*t).xy+texture2D(uN,w.zx/523.+vec2(-.003,.002)*t).xy-1.;
          vec2 g=(a*.55+b*.75)*amp;float fade=1./(1.+D/900.);
          vec2 sl=waveSlope(w.xz,t);vec3 n=normalize(vec3(-g.x*.42*fade-sl.x*1.6*fade,1.,-g.y*.42*fade-sl.y*1.6*fade));
          float F=.03+.97*pow(1.-max(dot(n,V),0.),5.);F=min(F,.86);
          vec3 r=reflect(-V,n);r.y=abs(r.y);vec3 s=skyBase(normalize(r));
          vec3 R=s;if(uMirror>.5){vec2 uv=q.xy/q.w+n.xz*vec2(.1,.16)*(.4+min(1.,140./D));R=texture2D(uR,clamp(uv,.002,.998)).rgb;}
          float up=dot(n,uSunDir);vec3 body=uDeep*(.55+.55*max(up,0.))+uDeep*vec3(.5,1.3,1.1)*max(0.,g.x+g.y)*.35;
          body+=uDeep*max(0.,wave(w.xz,t))*.55;vec3 c=mix(body,R,F);
          vec3 H=normalize(V+uSunDir);c+=uSun*pow(max(dot(n,H),0.),420.)*2.6*step(.01,uClouds);
          float cap=smoothstep(.72,1.1,a.x+b.y+.35*a.y+.22*max(0.,wave(w.xz,t)))*open*uChop;c=mix(c,(uLow+uMid)*.45+uFoam,cap*.4*fade);
          c=mix(uFogC,c,exp(-uFog*uFog*D*D));gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    water.frustumCulled = false; scene.add(water); hidden.push(water); W.follow = cam => { water.position.set(cam.position.x, 0, cam.position.z); if (rain.visible) { rainU.uAt.value.copy(cam.position); rainU.uClock.value = performance.now() / 1000 % 3600; } };

    const plane = new T.Plane(), q4 = new T.Vector4(), clip = new T.Vector4(), v = new T.Vector3(), rm = new T.Matrix4();
    W.reflect = function (cam) {
      if (!W.mirrorOn) { wu.uMirror.value = 0; return; }
      wu.uMirror.value = 1; cam.updateMatrixWorld();
      mirror.position.set(cam.position.x, -cam.position.y, cam.position.z);
      rm.extractRotation(cam.matrixWorld);
      v.set(0, 0, -1).applyMatrix4(rm); const tx = cam.position.x + v.x, ty = -(cam.position.y + v.y), tz = cam.position.z + v.z;
      mirror.up.set(0, 1, 0).applyMatrix4(rm); mirror.up.y *= -1;
      mirror.lookAt(tx, ty, tz); mirror.updateMatrixWorld(); mirror.projectionMatrix.copy(cam.projectionMatrix);
      texM.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
      plane.setFromNormalAndCoplanarPoint(v.set(0, 1, 0), new T.Vector3(0, -0.2, 0)).applyMatrix4(mirror.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const P = mirror.projectionMatrix.elements;
      q4.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
      clip.multiplyScalar(2 / clip.dot(q4)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w;
      const vis = hidden.map(o => o.visible); hidden.forEach(o => o.visible = false);
      const sa = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, mirror); renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = sa; hidden.forEach((o, i) => o.visible = vis[i]);
    };
    W.mirrorOn = true;

    // berth marking on the water, and the marker above it
    const bm = new T.Mesh(new T.PlaneGeometry(216, 34).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: W.U.uTime, uOk: { value: 0 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 u;uniform float uTime,uOk;void main(){vec2 p=(u-.5)*vec2(216.,34.);vec2 e=vec2(108.,17.)-abs(p);float m=min(e.x,e.y);float s=e.x<e.y?p.y:p.x;
        float l=step(m,1.6)*step(.4,fract(s/12.+uTime*.35));float f=.13+.06*sin(uTime*2.);vec3 c=mix(vec3(1.,.93,.55),vec3(.45,1.,.7),uOk);gl_FragColor=vec4(c,max(l*.95,f));}` }));
    bm.renderOrder = 3; scene.add(bm); W.berth = bm; W.noReflect.push(bm);
    const ar = new Builder(); ar.cyl(0.05, 9, 15, 0, 0, 0, '#ffe26a', 4, Math.PI); W.arrow = ar.mesh(false); W.arrow.material = new T.MeshBasicMaterial({ color: '#f2c94a' }); scene.add(W.arrow); W.noReflect.push(W.arrow);
    { const R = rng(6); W.gulls = Array.from({ length: 9 }, (_, i) => { const g = new T.Group(); for (const s of [-1, 1]) { const w = new T.BufferGeometry(); w.setAttribute('position', new T.Float32BufferAttribute([0, 0, -0.7, s * 2.6, 0.3, 0.5, 0, 0, 0.8], 3)); w.computeVertexNormals(); g.add(new T.Mesh(w, new T.MeshBasicMaterial({ color: '#f4f2ec', side: T.DoubleSide }))); } g.userData = { r: 45 + R() * 90, y: 42 + R() * 30, x: (R() - 0.5) * 120, w: (0.12 + R() * 0.12) * (i % 2 ? 1 : -1) }; scene.add(g); return g; }); }

    /* The harbour is built the first time a route needs it, then kept. */
    let lampSize = 800, L = [], lg = null, poolT = 0; water.scale.setScalar(2);
    W.useRoute = function (route) {
      const B = route.berth;
      if (!W.port) {
        const P = W.port = { group: new T.Group(), lamps: [], buoys: [], U: W.U, noReflect: W.noReflect }; scene.add(P.group);
        Nidaros.build(P, { placeBuoys });
        P.lampMesh = lampCloud(P.lamps = P.lamps.concat(extraLamps)); P.group.add(P.lampMesh); P.group.updateMatrixWorld(true);
        W.buoys = P.buoys; L = P.lamps; lg = P.lampMesh.geometry; P.lampMesh.material.uniforms.uH.value = lampSize;
      }
      for (const [k, o, there = true] of W.port.only || []) o.visible = [].concat(k).some(q => route === Sim.ROUTES[q]) === there;      // things that lie there in one mission only, or are away in it
      poolT = 0; W.U.uSea.value.set(...route.sea); bm.position.set(B.x, 0.7, B.z); bm.rotation.y = -B.dir; W.arrow.position.set((route.leave || B).x, 90, (route.leave || B).z);
    };
    /* lamps: one point cloud, sized in world units */
    function lampCloud(L) { const lg = new T.BufferGeometry(), lp = [], lc = [], ls = [];
    for (const l of L) { lp.push(...l.p); const c = new T.Color(l.c); l.rgb = [c.r, c.g, c.b]; lc.push(0, 0, 0); ls.push(l.s); }
    lg.setAttribute('position', new T.Float32BufferAttribute(lp, 3)); lg.setAttribute('color', new T.Float32BufferAttribute(lc, 3)); lg.setAttribute('size', new T.Float32BufferAttribute(ls, 1));
    const lamps = new T.Points(lg, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uH: { value: 800 }, uFog: wu.uFog },
      vertexShader: `attribute vec3 color;attribute float size;uniform float uH,uFog;varying vec3 c;void main(){vec4 m=modelViewMatrix*vec4(position,1.);c=color*exp(-uFog*uFog*m.z*m.z*.35);gl_Position=projectionMatrix*m;gl_PointSize=clamp(size*uH/-m.z,2.,90.);}`,
      fragmentShader: `varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),2.5)+smoothstep(.3,.1,d);gl_FragColor=vec4(c*a,1.);
        #include <colorspace_fragment>
      }` }));
    lamps.frustumCulled = false; return lamps; }
    // The nearest lamps strong enough to light their surroundings (see materials.js)
    W.pools = [];
    function choosePools(at) {
      const far = l => l.obj ? 0 : Math.hypot(l.p[0] - at.x, l.p[2] - at.z);
      W.pools = L.filter(l => l.r && !(l.obj && !l.obj.visible)).sort((a, b) => far(a) - far(b)).slice(0, Mat.MAX_POOLS);
      for (let i = 0; i < Mat.MAX_POOLS; i++) { const l = W.pools[i]; if (!l) { Mat.U.uPc.value[i].set(0, 0, 0); continue; } const c = new T.Color(l.c), k = l.k || 1; Mat.U.uPc.value[i].set(c.r * k, c.g * k, c.b * k); }
    }

    /** How far the storm reaches in towards the land: 1 out on the fjord, very little right at the shore. Made once, the first time there is a storm. */
    function shoreMap(dry) {
      const nx = SHORE.w / SHORE.s, nz = SHORE.h / SHORE.s, far = new Float32Array(nx * nz).fill(1e6), d = new Uint8Array(nx * nz * 4);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) for (const o of [0.25, 0.75]) for (const q of [0.25, 0.75]) if (dry(SHORE.x + (i + o) * SHORE.s, SHORE.z + (j + q) * SHORE.s)) far[j * nx + i] = 0;
      const pass = (i, j, p, q, c) => { if (p >= 0 && p < nx && q >= 0 && q < nz) far[j * nx + i] = Math.min(far[j * nx + i], far[q * nx + p] + c); };
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { pass(i, j, i - 1, j, 1); pass(i, j, i, j - 1, 1); pass(i, j, i - 1, j - 1, 1.41); pass(i, j, i + 1, j - 1, 1.41); }
      for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { pass(i, j, i + 1, j, 1); pass(i, j, i, j + 1, 1); pass(i, j, i + 1, j + 1, 1.41); pass(i, j, i - 1, j + 1, 1.41); }
      far.forEach((f, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255 * (0.05 + 0.95 * ss(1, 9, f)); d[i * 4 + 3] = 255; });
      const t = new T.DataTexture(d, nx, nz); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; W.U.uShore.value = t; return { nx, nz, d };
    }
    { const t = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; W.U.uShore.value = t; }

    /* rain, or snow in winter: streaks in a box that goes with the camera */
    const DROPS = 2600, dp = new Float32Array(DROPS * 6), de = new Float32Array(DROPS * 2); { const R = rng(12); for (let i = 0; i < DROPS; i++) { const p = [R(), R(), R()]; dp.set([...p, ...p], i * 6); de[i * 2 + 1] = 1; } }
    const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(dp, 3)); dg.setAttribute('e', new T.BufferAttribute(de, 1));
    const rainU = { uClock: { value: 0 }, uAt: { value: new T.Vector3() }, uFall: { value: new T.Vector3() }, uInk: { value: new T.Vector4() }, uLen: { value: 0.03 } };
    const rain = W.rain = new T.LineSegments(dg, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: rainU,
      vertexShader: 'attribute float e;uniform vec3 uAt,uFall;uniform float uClock,uLen;varying float k;void main(){vec3 B=vec3(90.,60.,90.),p=mod(position*B+uFall*uClock-uAt,B)-B*.5;k=smoothstep(45.,20.,length(p.xz))*smoothstep(1.5,5.,length(p))*(1.-e*.8);gl_Position=projectionMatrix*viewMatrix*vec4(p+uAt-uFall*uLen*e,1.);}',
      fragmentShader: 'uniform vec4 uInk;varying float k;void main(){gl_FragColor=vec4(uInk.rgb,uInk.a*k);\n#include <colorspace_fragment>\n}' }));
    rain.frustumCulled = false; rain.renderOrder = 5; rain.visible = false; scene.add(rain); hidden.push(rain);

    W.setSky = function (id) {
      const s = W.sky = skyOf(id); rain.visible = !!s.storm; if (s.storm) { const v = 0.3 + 0.55 * s.storm; if (s.snow) { rainU.uFall.value.set(13, -7, 9); rainU.uLen.value = 0.02; rainU.uInk.value.set(0.8, 0.85, 0.9, 0.75); } else { rainU.uFall.value.set(12, -34, 9); rainU.uLen.value = 0.035; rainU.uInk.value.set(v, v * 1.04, v * 1.08, 0.38); } }
      W.U.uTop.value.set(s.top); W.U.uMid.value.set(s.mid); W.U.uLow.value.set(s.low); W.U.uSun.value.set(s.sun); W.U.uClouds.value = s.clouds; W.U.uStars.value = s.stars || 0; W.U.uAurora.value = s.aurora || 0; Mat.U.uSnow.value = s.snow || 0; if (W.port.summer) W.port.summer.visible = !s.snow; wu.uFoam.value = 0.32 * (1 - s.night * 0.8); Mat.U.uPk.value = s.pools ?? s.night * 0.7;
      W.U.uSunDir.value.set(...s.dir).normalize();
      wu.uDeep.value.set(s.deep); wu.uFog.value = s.fog; wu.uFogC.value.set(s.low).lerp(new T.Color(s.mid), 0.45);
      scene.fog.color.copy(wu.uFogC.value); scene.fog.density = s.fog; if (id.endsWith('+thick')) scene.fog.color.copy(shown(wu.uFogC.value));
      hemi.color.set(s.mid).lerp(new T.Color('#fff'), 0.35); hemi.groundColor.set(s.ground); hemi.intensity = s.hemi;
      sun.color.set(s.sun); sun.intensity = s.light;
      Models.glow.mats.forEach(m => m.emissiveIntensity = s.night * 0.9);
    };
    W.setSea = (wind, swell) => { wu.uChop.value = 0.7 + Math.min(wind, 20) * 0.045; W.U.uSwell.value = swell; const big = swell > 2; if (big) W.shoreMap ||= shoreMap(Sim.ROUTES.tug.dry); W.U.uShoreOn.value = big ? 1 : 0; };
    W.size = (w, h) => { lampSize = h * renderer.getPixelRatio(); if (W.port) W.port.lampMesh.material.uniforms.uH.value = lampSize; };

    W.update = function (t, dt, focus) {
      W.U.uTime.value = t;
      sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(W.U.uSunDir.value, 700);
      const c = lg.attributes.color.array, night = W.sky.night;
      L.forEach((l, i) => {
        let k = l.day ? Math.max(0.55, night) : night;
        if (l.blink) k *= (t + l.off) % l.blink < l.blink * 0.35 ? 1.3 : 0.04;
        c[i * 3] = l.rgb[0] * k; c[i * 3 + 1] = l.rgb[1] * k; c[i * 3 + 2] = l.rgb[2] * k;
        if (l.obj) { const p = lg.attributes.position; if (!l.obj.visible) k = c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = 0; l.obj.localToWorld(v.set(...l.p)); p.setXYZ(i, v.x, v.y, v.z); p.needsUpdate = true; }
      });
      lg.attributes.color.needsUpdate = true;
      if ((poolT -= dt) <= 0) { poolT = 0.5; choosePools(focus); }
      W.pools.forEach((l, i) => { v.set(...l.p); if (l.obj) l.obj.localToWorld(v); Mat.U.uPp.value[i].set(v.x, v.y, v.z, l.r); });
      W.buoys.forEach((b, i) => { b.position.y = Math.sin(t * 1.3 + i) * 0.35 + W.wave(b.position.x, b.position.z, t); const { x, z } = b.position, lean = (dx, dz) => (W.wave(x + dx, z + dz, t) - W.wave(x - dx, z - dz, t)) / 6 * 1.4; const h = b.userData.heel || { hx: 0, hz: 0, dip: 0 }; b.position.y -= h.dip; b.rotation.x = Math.sin(t * 1.1 + i * 2) * 0.07 - lean(0, 3) + h.hz; b.rotation.z = Math.cos(t * 0.9 + i) * 0.07 + lean(3, 0) - h.hx; });
      W.gulls.forEach((g, i) => { const a = t * g.userData.w + i * 1.3, r = g.userData.r; g.position.set(focus.x + g.userData.x + Math.cos(a) * r, g.userData.y + Math.sin(a * 2) * 4, focus.z + Math.sin(a) * r); g.rotation.set(0, -a - Math.PI * (g.userData.w > 0 ? 1 : 0), 0.3); const f = Math.sin(t * 7 + i) * 0.55; g.children[0].rotation.z = f; g.children[1].rotation.z = -f; });
    };
    return W;
  }

  const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

  function placeBuoys(W, list) {
    W.buoys = list.map(([x, z, k], i) => {
      const no = 2 * list.slice(0, i).filter(q => q[2] === k).length + (k === 'r' ? 2 : 1);      // even to port, odd to starboard
      const m = Mat.afloat(Models.buoy(k === 'r', String(no))); m.position.set(x, 0, z); W.group.add(m); m.rotation.order = 'YXZ'; W.lamps.push({ p: [0, 7.3, 0], obj: m, c: k === 'r' ? '#ff3a2c' : '#3dff9a', s: 10, blink: 2.5, off: i * 0.35, day: 1 }); return m;
    });
  }

  window.World = { create, WAVE_GLSL };
})();
