/* Harbour Pilot: the harbour itself. Sky, water, land, port, lights. */
(function () {
  'use strict';
  const T = THREE, { Builder, rng, containers, crane, ship, truck, train } = Models;

  const SKIES = {
    morning: { top: '#2c73ad', mid: '#8fc3dc', low: '#dfeef0', sun: '#fff3dc', dir: [0.55, 0.62, 0.55], light: 3.0, hemi: 1.5, ground: '#8a8f7c', deep: '#0a4d55', fog: 0.00022, night: 0, clouds: 0.5 },
    golden: { top: '#3f78a6', mid: '#e3b98c', low: '#ffd9a0', sun: '#ffb765', dir: [-0.85, 0.27, -0.12], light: 3.6, hemi: 2.3, ground: '#8d7a62', deep: '#0c4048', fog: 0.0003, night: 0.25, clouds: 0.7 },
    dusk: { top: '#1c2a55', mid: '#8a5a78', low: '#f0895a', sun: '#ff8a55', dir: [-0.72, 0.13, -0.68], light: 2.0, hemi: 2.6, ground: '#6a6078', deep: '#0b2a38', fog: 0.00034, night: 1, clouds: 0.8 },
    night: { top: '#060b18', mid: '#14233a', low: '#2c3d52', sun: '#a3b9dc', dir: [0.62, 0.42, -0.5], light: 0.6, hemi: 1.1, ground: '#2c3440', deep: '#0c3344', fog: 0.00022, night: 1, clouds: 0.35, stars: 1, pools: 3.4 },
    elbe: { top: '#3a79b5', mid: '#a9cfe2', low: '#e6eeea', sun: '#fff1da', dir: [-0.35, 0.62, 0.7], light: 3.0, hemi: 1.6, ground: '#8b8c7a', deep: '#23423d', fog: 0.00016, night: 0, clouds: 0.75 },
    fog: { top: '#aebabd', mid: '#b9c2c2', low: '#bcc4c2', sun: '#e9e6da', dir: [0.4, 0.5, 0.6], light: 1.0, hemi: 2.5, ground: '#9a9c96', deep: '#4c5a57', fog: 0.0021, night: 0.45, clouds: 0 },
    city: { top: '#070c1a', mid: '#1b2740', low: '#4a4450', sun: '#a3b9dc', dir: [-0.62, 0.5, 0.3], light: 0.75, hemi: 1.25, ground: '#3a3a42', deep: '#0f2a30', fog: 0.00016, night: 1, clouds: 0.5, stars: 0.6, pools: 3.4 },
    fjord: { top: '#2a6bb0', mid: '#93c6e2', low: '#e2eeee', sun: '#fff0d8', dir: [-0.62, 0.5, 0.2], light: 3.1, hemi: 1.6, ground: '#87907a', deep: '#0b3d55', fog: 0.000075, night: 0, clouds: 0.55 },
    midsummer: { top: '#42699c', mid: '#d8a995', low: '#ffd296', sun: '#ffb068', dir: [-0.6, 0.17, -0.72], light: 3.3, hemi: 2.3, ground: '#84757a', deep: '#12384c', fog: 0.0001, night: 0.3, clouds: 0.8 },
    aurora: { top: '#050a1a', mid: '#122440', low: '#2b3f58', sun: '#b4c6e6', dir: [0.45, 0.5, -0.6], light: 0.7, hemi: 1.35, ground: '#48566a', deep: '#0a2433', fog: 0.00011, night: 1, clouds: 0.12, stars: 1, pools: 1.35, snow: 1, aurora: 1 },
  };

  /* the four times of day for exploring; the night is `aurora` */
  Object.assign(SKIES, {
    sunrise: { ...SKIES.morning, top: '#3b78b0', mid: '#b9cfd6', low: '#ffe3bd', sun: '#ffdca8', dir: [0.84, 0.3, 0.2], light: 3.1, hemi: 1.7, fog: 0.0001, clouds: 0.6 },
    midday: { ...SKIES.fjord, dir: [0.12, 0.86, 0.5], light: 3.4 },
    sunset: { ...SKIES.golden, dir: [-0.84, 0.2, -0.3], fog: 0.0001, night: 0.4, low: '#ffcf94' },
  });
  /** `midday+fog` or `aurora+storm`: the light of the hour, seen through the weather. */
  function skyOf(id) {
    const [hour, weather] = id.split('+'), s = SKIES[hour]; if (!weather) return s;
    const b = { sunrise: 0.86, midday: 1, sunset: 0.6, aurora: 0.13 }[hour] ?? 1, mixed = (c, grey, k) => new T.Color(grey).multiplyScalar(b).lerp(new T.Color(c), 1 - k), dim = { ...s, stars: 0, aurora: 0, pools: s.pools ?? s.night * 0.7 };
    if (weather === 'fog') return { ...dim, top: mixed(s.top, '#aebabd', 0.92), mid: mixed(s.mid, '#b9c2c2', 0.9), low: mixed(s.low, '#bcc4c2', 0.86), sun: mixed(s.sun, '#e9e6da', 0.5), deep: mixed(s.deep, '#4c5a57', 0.8), light: s.light * 0.3, hemi: s.hemi * 1.35, fog: 0.0021, clouds: 0, night: Math.max(s.night, 0.45) };
    return { ...dim, top: mixed(s.top, '#4a565f', 0.93), mid: mixed(s.mid, '#6f7c84', 0.92), low: mixed(s.low, '#8d999d', 0.88), sun: mixed(s.sun, '#8f9a9f', 0.9), deep: mixed(s.deep, '#1f3a42', 0.85), light: s.light * 0.24, hemi: s.hemi * 1.15, fog: 0.00042, clouds: 1, night: Math.max(s.night, 0.5), storm: b };
  }

  /* Swell. The same sum of sines moves the water in the shader and the ships in script. It dies out behind the breakwaters. */
  const SWELL = [[0.012, 0.045, 0.62, 0.5], [-0.03, 0.068, 0.83, 0.3], [0.09, 0.1, 1.15, 0.16]];
  const F4 = n => n.toFixed(4), SHORE = { x: -3600, z: -4400, w: 6800, h: 7200, s: 40 };
  const WAVE_GLSL = `uniform float uSwell,uShoreOn;uniform vec2 uSea;uniform sampler2D uShore;float opens(float z){float k=clamp((z-uSea.x)/(uSea.y-uSea.x),0.,1.);return k*k*(3.-2.*k);}
    float swellAmp(vec2 p){float k=mix(.12,1.,opens(p.y));if(uShoreOn>.5)k=min(k,texture2D(uShore,(p-vec2(${F4(SHORE.x)},${F4(SHORE.z)}))/vec2(${F4(SHORE.w)},${F4(SHORE.h)})).r);return uSwell*k;}      // big seas die down where the land is near
    float wave(vec2 p,float t){return swellAmp(p)*(${SWELL.map(([x, z, w, a]) => `${F4(a)}*sin(dot(p,vec2(${F4(x)},${F4(z)}))+t*${F4(w)})`).join('+')});}
    vec2 waveSlope(vec2 p,float t){return swellAmp(p)*(${SWELL.map(([x, z, w, a]) => `vec2(${F4(x * a)},${F4(z * a)})*cos(dot(p,vec2(${F4(x)},${F4(z)}))+t*${F4(w)})`).join('+')});}`;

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

  function create(scene, renderer, extraLamps) {
    const W = { scene, U: { uTop: { value: new T.Color() }, uMid: { value: new T.Color() }, uLow: { value: new T.Color() }, uSun: { value: new T.Color() }, uSunDir: { value: new T.Vector3() }, uClouds: { value: 0 }, uStars: { value: 0 }, uAurora: { value: 0 }, uSwell: { value: 0 }, uSea: { value: new T.Vector2(560, 900) }, uShore: { value: null }, uShoreOn: { value: 0 }, uTime: { value: 0 } } };
    const hidden = W.noReflect = [];
    W.wave = (x, z, t) => { let h = 0; for (const [kx, kz, w, a] of SWELL) h += a * Math.sin(kx * x + kz * z + w * t); return h * W.U.uSwell.value * Math.min(0.12 + 0.88 * ss(W.U.uSea.value.x, W.U.uSea.value.y, z), W.U.uShoreOn.value ? lee(x, z) : 1); };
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
    const wu = { ...W.U, uDeep: { value: new T.Color() }, uN: { value: normalTexture() }, uR: { value: rt.texture }, uM: { value: texM }, uMirror: { value: 1 }, uFog: { value: 0 }, uFogC: { value: new T.Color() }, uChop: { value: 1 }, uFoam: { value: 0.3 } };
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

    /* Ports. Each is built the first time a level needs it, then kept; only one is shown. */
    const ports = {}; let lampSize = 800, L = [], lg = null, poolT = 0;
    W.ready = id => !!ports[id];
    W.useRoute = function (route) {
      const id = route.port, B = route.berth;
      if (!ports[id]) {
        const P = ports[id] = { group: new T.Group(), lamps: [], buoys: [], cranes: [], U: W.U, noReflect: W.noReflect }; scene.add(P.group);
        if (id === 'haven') { buildLand(P.group); buildPort(P.group, P); buildSeamarks(P.group, P); } else (id === 'trondheim' ? Nidaros : Elbe).build(P, { placeBuoys });
        P.lampMesh = lampCloud(P.lamps = P.lamps.concat(extraLamps)); P.group.add(P.lampMesh); P.group.updateMatrixWorld(true);
      }
      water.scale.setScalar(id === 'trondheim' ? 2 : 1);
      for (const k in ports) ports[k].group.visible = k === id;
      for (const [k, o, there = true] of ports[id].only || []) o.visible = [].concat(k).some(q => route === Sim.ROUTES[q]) === there;      // things that lie there in one mission only, or are away in it
      const P = W.port = ports[id]; W.buoys = P.buoys; L = P.lamps; lg = P.lampMesh.geometry; P.lampMesh.material.uniforms.uH.value = lampSize; poolT = 0;
      W.U.uSea.value.set(...route.sea); bm.position.set(B.x, 0.7, B.z); bm.rotation.y = -B.dir; W.arrow.position.set(B.x, 90, B.z);
    };
    /* lamps: one point cloud per port, sized in world units */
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
      wu.uDeep.value.set(s.deep); if (W.port === ports.hamburg) wu.uDeep.value.lerp(new T.Color(s.night > 0.5 ? '#10201f' : '#3b4a3c'), 0.55); wu.uFog.value = s.fog; wu.uFogC.value.set(s.low).lerp(new T.Color(s.mid), 0.45);
      scene.fog.color.copy(wu.uFogC.value); scene.fog.density = s.fog;
      hemi.color.set(s.mid).lerp(new T.Color('#fff'), 0.35); hemi.groundColor.set(s.ground); hemi.intensity = s.hemi;
      sun.color.set(s.sun); sun.intensity = s.light;
      Models.glow.mats.forEach(m => m.emissiveIntensity = s.night * 0.9);
    };
    W.setSea = (wind, swell, route) => { wu.uChop.value = 0.7 + Math.min(wind, 20) * 0.045; W.U.uSwell.value = swell; const big = swell > 2 && Sim.ROUTES.tug && route.port === 'trondheim'; if (big) W.shoreMap ||= shoreMap(Sim.ROUTES.tug.dry); W.U.uShoreOn.value = big ? 1 : 0; };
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
      W.buoys.forEach((b, i) => { b.position.y = Math.sin(t * 1.3 + i) * 0.35 + W.wave(b.position.x, b.position.z, t); const { x, z } = b.position, lean = (dx, dz) => (W.wave(x + dx, z + dz, t) - W.wave(x - dx, z - dz, t)) / 6 * 1.4; b.rotation.x = b.userData.sunk ? 1.1 : Math.sin(t * 1.1 + i * 2) * 0.07 - lean(0, 3); b.rotation.z = Math.cos(t * 0.9 + i) * 0.07 + lean(3, 0); });
      W.port.cranes.forEach((g, i) => { if (g.userData.busy) g.userData.trolley.position.z = 14 + Math.sin(t * 0.25 + i * 1.7) * 26; });
      if (W.port.train) {                                    // the train waits, leaves through the tunnel, and comes back
        const c = t % 250, k = c < 125 ? ss(12, 112, c) : 1 - ss(135, 240, c);
        W.port.train.position.x = -250 - 960 * k;
      }
      W.gulls.forEach((g, i) => { const a = t * g.userData.w + i * 1.3, r = g.userData.r; g.position.set(focus.x + g.userData.x + Math.cos(a) * r, g.userData.y + Math.sin(a * 2) * 4, focus.z + Math.sin(a) * r); g.rotation.set(0, -a - Math.PI * (g.userData.w > 0 ? 1 : 0), 0.3); const f = Math.sin(t * 7 + i) * 0.55; g.children[0].rotation.z = f; g.children[1].rotation.z = -f; });
    };
    return W;
  }

  /* Terrain around the harbour */
  const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const H1 = (x, z) => Math.sin(x * 0.0041 + 1.3) * Math.cos(z * 0.0052) + 0.5 * Math.sin(x * 0.011 + z * 0.007) + 0.25 * Math.sin(x * 0.027 - z * 0.023);
  const RAIL_Z = -613, TUNNEL_X = -901;
  const inTown = (x, z) => x > 466 && z > -410 && z < 600 && x < 880 - Math.abs(z - 70) * 0.42 + Math.sin(z * 0.021) * 26;
  function ground(x, z) {
    const back = Math.max(0, z - 480) * 0.9;
    const d = Math.max(-(z + 830), -720 - x - back, x - 560 - back);
    if (d < 0 || (x > -905 && x < -600 && Math.abs(z - RAIL_Z) < 62)) return -8;     // the railway cutting stays open
    return 3.6 + ss(60, 1100, d) * 190 * (0.62 + 0.38 * H1(x, z)) + ss(0, 200, d) * 10 - (1 - ss(0, 30, d)) * 10;
  }
  function buildLand(scene) {
    const g = new T.PlaneGeometry(9000, 6600, 220, 170).rotateX(-Math.PI / 2).translate(0, 0, -900);
    const p = g.attributes.position, col = [], c = new T.Color();
    const sand = new T.Color('#c9b98d'), grass = new T.Color('#7d9152'), wood = new T.Color('#3f6243'), rock = new T.Color('#8d8a7c');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = ground(x, z); p.setY(i, y);
      const k = H1(x * 3.1, z * 2.7);
      c.copy(sand).lerp(grass, ss(4, 14, y)).lerp(wood, ss(18, 70, y + k * 26)).lerp(rock, ss(150, 210, y + k * 20) * 0.7); if (inTown(x, z)) c.set('#a59d8c'); col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new T.Mesh(g, Mat.lit(new T.MeshLambertMaterial({ vertexColors: true }), Mat.SURF.ground)); m.receiveShadow = false; scene.add(m);

    const R = rng(8), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), V = new T.Vector3();
    const trees = [];
    while (trees.length < 2200) { const x = (R() - 0.5) * 4200, z = -1900 + R() * 2700, y = ground(x, z); if (y > 14 && y < 130 && H1(x * 2, z * 2) > -0.5 && !inTown(x - 22, z)) trees.push([x, y, z]); }
    const tm = new T.InstancedMesh(new T.ConeGeometry(6, 18, 6).translate(0, 8, 0), Mat.lit(new T.MeshLambertMaterial({ color: '#fff' })), trees.length);
    trees.forEach(([x, y, z], i) => { const s = 0.6 + R() * 0.8; tm.setMatrixAt(i, M.compose(V.set(x, y, z), Q.identity(), S.set(s, s * (0.8 + R() * 0.6), s))); tm.setColorAt(i, new T.Color('#345a3c').lerp(new T.Color('#6f8546'), R() * 0.7)); });
    scene.add(tm);
  }

  const LAND_Y = 4, SF = Mat.SURF;
  function slab(b, poly, color, y = LAND_Y) {
    const x0 = Math.min(...poly.map(p => p[0])), x1 = Math.max(...poly.map(p => p[0])), z0 = Math.min(...poly.map(p => p[1])), z1 = Math.max(...poly.map(p => p[1]));
    b.box(x1 - x0, y + 8, z1 - z0, (x0 + x1) / 2, (y - 8) / 2, (z0 + z1) / 2, color);
  }

  function buildPort(scene, W) {
    const lamps = W.lamps, R = rng(4);
    const b = new Builder(), Q = Sim.QUAY_Z, O = n => Sim.OBSTACLES.find(o => o.name === n).poly;
    b.surf(SF.concrete); slab(b, [[-1100, -1000], [1000, Q]], '#a9a69c'); slab(b, O('the east shore'), '#b3ab99'); slab(b, O('the west shore'), '#a7a294'); slab(b, [[-660, 41.5], [18.5, 188.5]], '#a9a69c');
    b.surf(SF.plain);
    // quay face: cope, fenders, bollards, markings
    b.box(1070, 0.8, 1.4, -105, LAND_Y + 0.4, Q - 0.7, '#e0b437');
    for (let x = -630; x < 430; x += 14) b.box(2.4, 4.6, Sim.FENDER, x, 1.6, Q + Sim.FENDER / 2, '#1d1f20');
    for (let x = -630; x < 430; x += 28) b.cyl(0.7, 0.5, 1.3, x, LAND_Y + 0.9, Q - 3, '#2a2c2d', 8);
    for (let x = -630; x < 10; x += 14) b.box(2.4, 4.6, 1.5, x, 1.6, 40.8, '#1d1f20').box(2.4, 4.6, 1.5, x, 1.6, 189.2, '#1d1f20');
    b.box(650, 0.8, 1.2, -310, LAND_Y + 0.4, 42.2, '#e0b437');
    for (const z of [-5, -31]) b.box(1060, 0.12, 0.5, -105, LAND_Y + 0.08, Q + z, '#54524c');
    for (const z of [-46, -52, -58]) b.box(1060, 0.1, 0.35, -105, LAND_Y + 0.07, Q + z, '#ece7d6');

    // container yard
    const list = [];
    for (let blk = 0; blk < 3; blk++) for (let x = -590; x < 400; x += 13) {
      if (Math.abs(((x + 590) % 260) - 247) < 13) continue;
      for (let r = 0; r < 6; r++) { const n = Math.floor(R() * 3.2 + (blk ? 1.6 : 0.4)); for (let k = 0; k < n; k++) list.push([x, LAND_Y + 1.35 + k * 2.6, Q - 74 - blk * 42 - r * 2.8, 1]); }
    }
    scene.add(containers(list, 77));
    for (let blk = 0; blk < 3; blk++) for (let i = 0; i < 3; i++) {       // yard gantries
      const x = -480 + i * 330 + blk * 70, z = Q - 81 - blk * 42, c = '#2f6f8f';
      for (const dx of [-6, 6]) for (const dz of [-13, 13]) b.box(1, 20, 1, x + dx, LAND_Y + 10, z + dz, c);
      for (const dx of [-6, 6]) b.box(1.2, 1.6, 28, x + dx, LAND_Y + 20, z, c); b.box(12, 1.2, 3, x, LAND_Y + 21, z + 3, '#f3f1ea');
    }
    for (let i = 0; i < 16; i++) {                                        // terminal tractors
      const x = -560 + i * 62 + R() * 30, z = Q - 49 - (i % 2) * 6; b.box(3, 3, 2.5, x, LAND_Y + 1.9, z, '#f3f1ea').box(12.5, 0.6, 2.4, x + 8, LAND_Y + 1.2, z, '#3b3f40'); if (i % 3) b.box(12.2, 2.6, 2.44, x + 8, LAND_Y + 2.9, z, ['#b5402c', '#1f5d8c', '#e0a72e'][i % 3]);
    }
    buildHinterland(scene, W, b, R);

    // cranes: idle ones at the berth, busy ones over the moored ships
    W.cranes = [];
    for (const [x, busy, c] of [[-460, 1, '#d8492c'], [-385, 1, '#d8492c'], [-205, 0, '#2c6f94'], [-140, 0, '#2c6f94'], [-75, 0, '#2c6f94'], [70, 1, '#d8492c'], [150, 1, '#d8492c'], [330, 0, '#2c6f94']]) {
      const g = crane(c); g.position.set(x, LAND_Y, Q - 5); g.userData.busy = busy; if (!busy) g.userData.trolley.position.z = -14; scene.add(g); W.cranes.push(g);
      lamps.push({ p: [x, LAND_Y + 66, Q - 7], c: '#ff3b2a', s: 5, blink: 2.4, off: 0 }, { p: [x, LAND_Y + 43, Q + 12], c: '#ffe9c0', s: 9 }, { p: [x, LAND_Y + 43, Q - 18], c: '#ffe9c0', s: 9 });
    }

    // moored ships
    const liv = [{ hull: '#23507a', name: 'ATLAS LINES', funnel: '#23507a' }, { hull: '#2f6b57', name: 'EVERTIDE', funnel: '#2f6b57' }, { hull: '#6d2a35', name: 'SOLVEIG', funnel: '#6d2a35', load: 0.5 }];
    Sim.MOORED.forEach((m, i) => { const s = ship({ seed: m.seed, ...liv[i] }); s.position.set(m.x, 0, m.z); s.rotation.y = -m.psi; s.updateMatrixWorld(); scene.add(Afloat.model(Sim.craftAt(m.x, m.z), s)); });

    // mole: tank farm, sheds, light at the head
    for (let i = 0; i < 7; i++) {
      const x = -560 + i * 62, r = 21 + (i % 3) * 3, z = 138, top = LAND_Y + 20;
      b.surf(SF.steel).cyl(r, r, 20, x, LAND_Y + 10, z, i % 2 ? '#f0ede3' : '#dcd8cb', 40).cyl(r * 0.15, r, 2.6, x, top + 1.3, z, '#cbc6b8', 40).cyl(r + 0.25, r + 0.25, 2, x, LAND_Y + 16.5, z, ['#d8492c', '#2c6f94'][i % 2], 40);
      b.surf(SF.concrete).cyl(r + 2.5, r + 2.5, 0.6, x, LAND_Y + 0.3, z, '#9a978c', 40).surf(SF.plain);
      for (const y of [7, 13, 20]) b.cyl(r + 0.18, r + 0.18, 0.3, x, LAND_Y + y, z, '#b5b1a4', 40);
      for (let k = 0; k < 15; k++) { const a = -2.6 + k * 0.12, c = -2.6 + (k + 1) * 0.12, y = LAND_Y + k * 1.34, q = r + 0.9; b.beam([x + Math.cos(a) * q, y, z + Math.sin(a) * q], [x + Math.cos(c) * q, y + 1.34, z + Math.sin(c) * q], 0.7, '#6d7678').beam([x + Math.cos(a) * (q + 0.5), y + 1.3, z + Math.sin(a) * (q + 0.5)], [x + Math.cos(c) * (q + 0.5), y + 2.64, z + Math.sin(c) * (q + 0.5)], 0.14, '#e0b437'); }
      for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832, c = (k + 1) / 24 * 6.2832; b.beam([x + Math.cos(a) * r, top + 1.1, z + Math.sin(a) * r], [x + Math.cos(c) * r, top + 1.1, z + Math.sin(c) * r], 0.13, '#e9e6dc').box(0.13, 1.1, 0.13, x + Math.cos(a) * r, top + 0.55, z + Math.sin(a) * r, '#e9e6dc'); }
      b.beam([x, LAND_Y + 2, z - r], [x, LAND_Y + 3, 92], 0.7, '#9aa0a0');
    }
    b.surf(SF.plaster).box(90, 11, 30, -110, LAND_Y + 5.5, 140, '#a9523c').surf(SF.cladding).box(92, 1.2, 32, -110, LAND_Y + 11.4, 140, '#5a5f60').surf(SF.plain);
    for (let k = -36; k <= 36; k += 12) b.box(6, 6.5, 0.3, -110 + k, LAND_Y + 3.3, 124.8, '#4c5658').box(6, 1.4, 0.3, -110 + k, LAND_Y + 9, 124.8, '#2c3a40');
    b.surf(SF.steel).box(400, 1, 2, -360, LAND_Y + 3, 88, '#9aa0a0').box(400, 1, 2, -360, LAND_Y + 3, 92, '#d0b24a').surf(SF.plain);
    for (let x = -555; x < -165; x += 15) b.box(0.6, 3, 6, x, LAND_Y + 1.4, 90, '#6d7678');
    { const t = new Builder(); Models.lighthouse(t, 0, 0, '#c8332b', 2, false); b.merge(t, 6, LAND_Y - 5.85 * 0.72, 115, 0.72); }
    lamps.push({ p: [6, LAND_Y + 16.8, 115], c: '#ff3a2c', s: 14, blink: 3, off: 0.6, day: 1 });
    for (let x = -560; x < 420; x += 105) { b.surf(SF.steel).cyl(0.35, 0.6, 27, x, LAND_Y + 13.5, Q - 40, '#8b9294', 8).box(5, 0.8, 1.4, x, LAND_Y + 27, Q - 40, '#5d6468'); lamps.push({ p: [x, LAND_Y + 27, Q - 39], c: '#ffdca8', s: 13, r: 150, k: 1.5 }); }
    for (let x = -560; x < 0; x += 133) { b.cyl(0.25, 0.45, 18, x, LAND_Y + 9, 62, '#8b9294', 8); lamps.push({ p: [x, LAND_Y + 18, 62], c: '#ffc27a', s: 9, r: 105, k: 1.1 }); }

    // Town on the east shore: terraces in pairs with a yard between, cross streets, a church square.
    // Walls stand on a 3.2 m grid so the facade texture gives whole windows.
    const wall = ['#ecd0a8', '#dc9468', '#f3ecda', '#cf7560', '#e8d595', '#c3d0ca', '#f0e2ce', '#d9b48a'], roof = ['#b8694c', '#a25a42', '#b5774f', '#8d5444', '#77716c', '#c08560'], M = 3.2;
    const terrace = (x0, z, bays, storeys, deep) => {
      const w = deep * M, len = bays * M, x = x0 + w / 2, zc = z + len / 2, g = Math.max(LAND_Y, ground(x, zc)), base = Math.floor(g / M) * M, h = storeys * M, top = base + h, rh = w * 0.34;
      b.surf(SF.facade).box(w, h + 9.6, len, x, top - (h + 9.6) / 2, zc, wall[Math.floor(R() * wall.length)]);
      const rc = roof[Math.floor(R() * roof.length)], e = w / 2 + 0.5, v = [[-e, 0], [0, rh], [e, 0]], tri = new T.BufferGeometry(), q = [];
      const P = (k, end) => [v[k][0], v[k][1], end * len / 2];
      for (const [a, c] of [[0, 1], [1, 2]]) q.push(...P(a, 1), ...P(c, 1), ...P(c, -1), ...P(a, 1), ...P(c, -1), ...P(a, -1));
      tri.setAttribute('position', new T.Float32BufferAttribute(q, 3)); tri.computeVertexNormals(); b.surf(SF.tiles).add(tri, rc, x, top, zc);
      const gb = new T.BufferGeometry(); gb.setAttribute('position', new T.Float32BufferAttribute([...P(0, 1), ...P(2, 1), ...P(1, 1), ...P(2, -1), ...P(0, -1), ...P(1, -1)], 3)); gb.computeVertexNormals(); b.surf(SF.plaster).add(gb, '#e6dcc8', x, top, zc);
      if (R() < 0.7) b.box(0.9, 2.2, 1.3, x + (R() - 0.5) * w * 0.4, top + rh, zc + (R() - 0.5) * len * 0.6, '#9a5a45');
    };
    const square = (x, z) => x < 580 && z > 42 && z < 128;
    for (let col = 0; col < 11; col++) for (const half of [0, 1]) {
      const x0 = 148 * M + col * 13 * M + half * 6 * M; let z = -125 * M, run = 0;
      while (z < 595) {
        const bays = 3 + Math.floor(R() * 3), len = bays * M;
        if (run > 62) { z += 3 * M; run = 0; continue; }                                    // cross street
        const mid = z + len / 2; if (!inTown(x0 + 4, mid) || square(x0, mid) || (!col && Math.abs(mid - 398) < 26)) { z += len; run = 0; continue; }
        const core = 1 - Math.min(1, Math.hypot(x0 - 520, mid - 80) / 480); terrace(x0, z, bays, 2 + Math.round(R() * 1.4 + core * 1.8), 4); z += len; run += len;
      }
    }
    for (let col = 0; col < 8; col++) for (let z = -330; z < 520; z += 72) { const x = 148 * M + col * 13 * M + 11.6 * M; if (inTown(x, z)) lamps.push({ p: [x, Math.max(LAND_Y, ground(x, z)) + 7, z], c: '#ffcf8a', s: 5 }); }
    b.surf(SF.tiles); for (const o of [-1, 1]) b.box(10.5, 0.5, 31, 530 + o * 4, LAND_Y + 23, 90, '#6f6a66', 0, 0, -o * 0.72);
    b.surf(SF.plain); for (let k = 0; k < 5; k++) for (const o of [-1, 1]) b.box(0.3, 8, 2, 530 + o * 7, LAND_Y + 11, 80 + k * 5.4, '#33424a'); for (const y of [24, 36]) b.box(0.3, 5, 2, 514.4, LAND_Y + y, 72, '#33424a').box(2, 5, 0.3, 520, LAND_Y + y, 77.6, '#33424a'); b.cyl(1.9, 1.9, 0.3, 514.3, LAND_Y + 41, 72, '#f7f3e6', 20, 0, Math.PI / 2);
    b.surf(SF.plaster).box(14, 20, 30, 530, LAND_Y + 10, 90, '#efe6d2').box(8, 6, 29, 530, LAND_Y + 21, 90, '#efe6d2').box(11, 44, 11, 520, LAND_Y + 22, 72, '#efe6d2').cyl(0.1, 8.6, 24, 520, LAND_Y + 56, 72, '#4f7d74', 4).surf(SF.cladding); // church
    b.box(26, 8, 22, 462, LAND_Y + 4, 400, '#f3f1ea').box(30, 1, 26, 462, LAND_Y + 8.5, 400, '#1c5f86').box(22, 1.4, 8, 428, 2.6, 400, '#6d6a62');    // ferry terminals
    b.box(26, 8, 22, -668, LAND_Y + 4, 400, '#f3f1ea').box(30, 1, 26, -668, LAND_Y + 8.5, 400, '#1c5f86').box(22, 1.4, 8, -632, 2.6, 400, '#6d6a62');
    let st = 0; for (let z = -300; z < 560; z += 38) { b.cyl(0.2, 0.3, 9, 440, LAND_Y + 4.5, z, '#3b3f40', 6); lamps.push({ p: [440, LAND_Y + 9, z], c: '#ffcf8a', s: 5, ...(++st % 4 === 1 ? { r: 95, k: 0.9 } : {}) }); }
    b.surf(SF.cladding); for (let i = 0; i < 9; i++) { const x = -720 - R() * 120, z = -300 + i * 95; b.box(50 + R() * 40, 10 + R() * 9, 50, x, LAND_Y + 6, z, ['#a9b7ba', '#c5b9a0', '#9c4a36'][i % 3]); }
    b.surf(SF.plain);
    // yachts on the east side
    for (let i = 0; i < 16; i++) { const z = 470 + (i % 8) * 10, x = 408 - Math.floor(i / 8) * 26; b.box(9, 1.6, 3, x, 0.8, z, '#fbf9f2').box(4, 1, 2, x, 2, z, i % 3 ? '#fbf9f2' : '#1c5f86').cyl(0.1, 0.12, 13, x - 0.5, 8, z, '#d8d5cc', 5); }
    scene.add(b.mesh());

    // wind turbines on the ridge
    const tb = new Builder(); for (let i = 0; i < 6; i++) { const x = -1500 + i * 260, z = -1500 - (i % 2) * 120, y = ground(x, z); tb.cyl(1.4, 2.6, 90, x, y + 42, z, '#f3f1ea', 8); for (let k = 0; k < 3; k++) { const a = k * 2.094 + i; tb.beam([x, y + 87, z + 3], [x + Math.sin(a) * 42, y + 87 + Math.cos(a) * 42, z + 3], 1.6, '#f3f1ea'); } } scene.add(tb.mesh(false));

  }

  /* Behind the container yard: railway, storage halls, lorry park */
  function buildHinterland(scene, W, b, R) {
    const Y = LAND_Y, lamps = W.lamps, colors = ['#d6d0c0', '#9fb1b8', '#c5b08e', '#8fa39a', '#b9745a', '#dcdad2'];
    // tracks: two run out through the tunnel, two sidings stop at buffers
    [0, 6, 12, 18].forEach((o, i) => {
      const z = RAIL_Z + 9 - o, x0 = i === 1 || i === 2 ? TUNNEL_X - 30 : -640, x1 = 415, L = x1 - x0, xc = (x0 + x1) / 2;
      b.surf(SF.ground).box(L, 0.3, 4.4, xc, Y + 0.12, z, '#7d766a').surf(SF.plain);
      for (const s of [-0.75, 0.75]) b.box(L, 0.2, 0.16, xc, Y + 0.5, z + s, '#a7a39a');
      for (let x = x0; x < x1; x += 2.2) b.box(0.45, 0.16, 2.6, x, Y + 0.33, z, '#574a3d');
      for (const x of i === 1 || i === 2 ? [x1] : [x0, x1]) b.box(0.6, 1.3, 2.6, x, Y + 0.9, z, '#c8332b').box(0.7, 0.3, 2.7, x, Y + 1.1, z, '#f1efe7');
    });
    // tunnel mouth in the western hillside
    b.surf(SF.concrete).box(36, 13, 5, TUNNEL_X - 14, Y + 5.5, RAIL_Z + 11.5, '#b5b0a2').box(36, 13, 5, TUNNEL_X - 14, Y + 5.5, RAIL_Z - 11.5, '#b5b0a2').box(37, 5, 28, TUNNEL_X - 14, Y + 11, RAIL_Z, '#c2bcad').box(4, 9, 44, TUNNEL_X - 6, Y + 3, RAIL_Z + 34, '#b5b0a2').box(4, 9, 44, TUNNEL_X - 6, Y + 3, RAIL_Z - 34, '#b5b0a2').surf(SF.plain).box(0.6, 9, 18, TUNNEL_X + 2, Y + 4, RAIL_Z, '#0b0c0d');
    // trains: one stands in the siding, one comes and goes
    const parked = train(41, 15, '#2c6f94'); parked.position.set(-310, Y + 0.6, RAIL_Z + 9); scene.add(parked);
    W.train = train(52, 14); W.train.position.set(-250, Y + 0.6, RAIL_Z + 3); scene.add(W.train);
    lamps.push({ obj: W.train, p: [-0.3, 2.4, 0.9], c: '#fff1d6', s: 5 }, { obj: W.train, p: [-0.3, 2.4, -0.9], c: '#fff1d6', s: 5 });

    // storage halls in two rows, facing a lorry park
    const hall = (x, z, w, d, h, face) => {
      const c = colors[Math.floor(R() * colors.length)], rc = ['#6d7678', '#8b9294', '#7a5148', '#5f6f78'][Math.floor(R() * 4)], rise = d * 0.09, f = z + face * d / 2;
      b.surf(SF.cladding).box(w, h, d, x, Y + h / 2, z, c);
      for (const s of [-1, 1]) b.box(w + 1.4, 0.4, d / 2 + 1, x, Y + h + rise / 2, z + s * d / 4, rc, 0, s * Math.atan2(rise, d / 2));
      const g = new T.BufferGeometry(), q = d / 2; g.setAttribute('position', new T.Float32BufferAttribute([w / 2, 0, q, w / 2, 0, -q, w / 2, rise, 0, -w / 2, 0, -q, -w / 2, 0, q, -w / 2, rise, 0], 3)); g.computeVertexNormals(); b.add(g, c, x, Y + h, z).surf(SF.plain);
      b.box(w + 0.2, 1.1, d + 0.2, x, Y + 0.55, z, '#8a877d');
      for (let k = -w / 2 + 8; k < w / 2 - 5; k += 9) b.box(5, 5, 0.4, x + k, Y + 2.9, f + face * 0.1, '#4c585b').box(5.8, 0.4, 2, x + k, Y + 5.8, f + face * 1, '#d9a62e').box(0.35, 1, 0.4, x + k - 2.9, Y + 1.2, f + face * 0.3, '#1d1f20').box(0.35, 1, 0.4, x + k + 2.9, Y + 1.2, f + face * 0.3, '#1d1f20');
      for (let k = -w / 2 + 12; k < w / 2 - 8; k += 17) for (const s of [-1, 1]) b.box(7, 0.3, d * 0.2, x + k, Y + h + rise * 0.5 + 0.28, z + s * d / 4, '#cfdde0', 0, s * Math.atan2(rise, d / 2));
      for (let k = -w / 2 + 20; k < w / 2; k += 34) b.cyl(0.8, 0.8, 1.6, x + k, Y + h + rise + 0.8, z, '#c4c8c4', 10);
    };
    for (const [z, d, face] of [[-664, 44, -1], [-764, 50, 1]]) for (let x = -625; x < 385;) { const w = 62 + R() * 66; hall(x + w / 2, z, w, d, 11 + R() * 6, face); x += w + 9; }
    for (let i = 0; i < 6; i++) { const x = 412 - (i % 2) * 0, z = -655 - i * 22; if (i < 5) b.surf(SF.steel).cyl(7.5, 7.5, 24, x, Y + 12, z, '#dcd8cb', 24).cyl(1, 7.5, 3.4, x, Y + 25.7, z, '#b9b5a8', 24).surf(SF.plain); }   // cement silos

    const cabs = ['#c8332b', '#f1efe7', '#2c6f94', '#e0a72e', '#3d7550', '#efe9dc', '#4a5a66'], pick = a => a[Math.floor(R() * a.length)];
    for (let x = -604; x < 372; x += 4.6) {
      if (Math.abs((x + 604) % 184 - 176) < 9) continue;                                    // ways through
      b.box(0.14, 0.08, 17, x - 2.3, Y + 0.06, -713, '#ece7d6');
      if (R() < 0.62) truck(b, x, Y, -713, pick(cabs), Math.floor(R() * 2.8), pick(['#b5402c', '#1f5d8c', '#d9d6cc', '#2f7f86', '#c9612a', '#f1efe7']));
    }
    for (let x = -560; x < 400; x += 140) { b.cyl(0.25, 0.45, 20, x, Y + 10, -640, '#8b9294', 8).cyl(0.25, 0.45, 20, x + 60, Y + 10, -700, '#8b9294', 8); lamps.push({ p: [x, Y + 20, -640], c: '#ffdca8', s: 10 }, { p: [x + 60, Y + 20, -700], c: '#ffdca8', s: 10, ...(x % 280 === 0 ? { r: 130, k: 1.2 } : {}) }); }
  }

  function placeBuoys(W, list) {
    W.buoys = list.map(([x, z, k], i) => {
      const no = 2 * list.slice(0, i).filter(q => q[2] === k).length + (k === 'r' ? 2 : 1);      // even to port, odd to starboard
      const m = Models.buoy(k === 'r', String(no)); m.position.set(x, 0, z); W.group.add(m); m.rotation.order = 'YXZ'; W.lamps.push({ p: [0, 7.3, 0], obj: m, c: k === 'r' ? '#ff3a2c' : '#3dff9a', s: 10, blink: 2.5, off: i * 0.35, day: 1 }); return m;
    });
  }

  function buildSeamarks(scene, W) {
    const R = rng(6), lamps = W.lamps;
    // breakwater armour
    const rocks = []; for (const [x0, z0, x1, z1, w] of Sim.BREAKWATERS) { const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L; for (let i = 0; i < L * 2.1; i++) { const a = R() * L, o = (R() - 0.5) * w; rocks.push([x0 + ux * a - uz * o, (1 - Math.abs(o) / w * 2) * 4.2 - 0.6, z0 + uz * a + ux * o, 2.4 + R() * 2.6]); } }
    const rm = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), Mat.lit(new T.MeshLambertMaterial({ color: '#fff' }), 'rock'), rocks.length), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler();
    rocks.forEach(([x, y, z, s], i) => { rm.setMatrixAt(i, M.compose(new T.Vector3(x, y, z), Q.setFromEuler(E.set(R() * 6, R() * 6, 0)), new T.Vector3(s, s * 0.8, s))); rm.setColorAt(i, new T.Color(['#a39d90', '#8f9093', '#a8957c', '#86888a'][Math.floor(R() * 4)]).multiplyScalar(0.7 + R() * 0.5)); }); rm.castShadow = rm.receiveShadow = true; scene.add(rm);
    const b = new Builder().surf(SF.concrete);
    for (const [x0, z0, x1, z1] of Sim.BREAKWATERS) { const L = Math.hypot(x1 - x0, z1 - z0); b.box(L, 7, 6, (x0 + x1) / 2, 1.8, (z0 + z1) / 2, '#b9b4a6', -Math.atan2(z1 - z0, x1 - x0)); }
    for (const [x, z, c, l] of [[-122, 649, '#c8332b', '#ff3a2c'], [132, 649, '#1f7f50', '#3dff9a']]) {
      Models.lighthouse(b, x, z, c);
      lamps.push({ p: [x, 29.2, z], c: l, s: 26, blink: 4, off: x > 0 ? 2 : 0, day: 1 }, { p: [x, 11, z + (x > 0 ? 9 : 9)], c: '#ffe2b8', s: 3, r: 60, k: 0.55 });
    }
    scene.add(b.mesh());
    placeBuoys(W, Sim.BUOYS);
  }

  window.World = { create, WAVE_GLSL };
})();
