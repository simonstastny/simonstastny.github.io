/* Trondheim port: input, camera, instruments and the main loop. */
{
  const $ = id => document.getElementById(id), S = window.Sim, { clamp } = S;
  const levels = $('levels');
  let best = {}; try { best = JSON.parse(localStorage.getItem('harbour-pilot-best')) || {}; } catch (e) {}

  const showLevels = ready => {
    const row = (l, i) => `<button data-i="${i}" ${l.route === 'tug' ? 'class="tug"' : ''} ${ready ? '' : 'disabled'}><b>${l.name}</b><span>${l.cond}</span><em>${ready ? (best[l.id] && l.route !== 'tug' ? 'Best ' + (+best[l.id]) : 'Start') : 'Loading'}</em></button>`;
    levels.innerHTML = S.LEVELS.map((l, i) => [l, i]).sort(([a], [b]) => (b.route === 'tug') - (a.route === 'tug')).map(q => row(...q)).join('');
  };
  showLevels(false);

  /** Fade the loading screen away. */
  const reveal = () => { const l = $('loading'); if (!l) return; l.classList.add('done'); setTimeout(() => l.remove(), 800); };
  let renderer = null;
  try { if (window.THREE) renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); } catch (e) {}
  if (!renderer) {
    levels.textContent = window.THREE ? 'This game needs WebGL, and this browser has it turned off.' : 'The 3D library could not be loaded. Check your connection and reload the page.'; reveal();
  } else Promise.race([document.fonts?.load('700 92px "Barlow Condensed"'), new Promise(r => setTimeout(r, 1500))]).catch(() => 0).then(boot).catch(e => { levels.textContent = 'The game could not start. Reload the page to try again.'; reveal(); throw e; });  // the ships carry their names in this font

  function boot() {
    const T = THREE, scene = new T.Scene(), camera = new T.PerspectiveCamera(50, 1, 2, 26000);
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;

    /* player's ship and escorts, with the lights they carry */
    const boxes = Models.ship({ seed: 1 }), oiler = Models.ship({ seed: 6, hull: '#7a2320', funnel: '#1d3f6e', name: 'FJORDGLIMT', tanker: 1, deck: '#8d9a86' }), cargo = new THREE.Group().add(boxes, oiler), nord = Nordlys.build(true), apex = new THREE.Group(), ship = new THREE.Group().add(cargo, nord, apex), tug = Models.tug(), cat = Models.catamaran(), launch = Models.launch();
    const craft = { ferry: cat, launch }, movers = [cat, launch];
    const world = World.create(scene, renderer, [
      { obj: cargo, p: [-15.2, 34, 50], c: '#ff3a2c', s: 7 }, { obj: cargo, p: [15.2, 34, 50], c: '#3dff9a', s: 7 }, { obj: cargo, p: [0, 25.4, -90], c: '#fff1d6', s: 8 }, { obj: cargo, p: [0, 49.6, 54.5], c: '#fff1d6', s: 8 },
      { obj: cargo, p: [0, 34, 40], c: '#ffe2b0', s: 0, r: 85, k: 0.75 }, { obj: cargo, p: [-9, 26, 67], c: '#ffe2b0', s: 5, r: 48, k: 0.8 }, { obj: cargo, p: [9, 26, 67], c: '#ffe2b0', s: 5, r: 48, k: 0.8 }, { obj: cargo, p: [0, 21, -86], c: '#ffe2b0', s: 0, r: 40, k: 0.6 },
      ...Nordlys.SAILING.map(l => ({ obj: nord, ...l })), ...Apex.SAILING.map(l => ({ obj: apex, ...l })),
      { obj: launch, p: [0, 4.6, -2.9], c: '#fff1d6', s: 4, r: 32, k: 0.8 }, { obj: launch, p: [0, 3.35, 7.1], c: '#ffd28a', s: 4 },
      { obj: cat, p: [0, 14, 0], c: '#fff1d6', s: 8, r: 45, k: 0.9 }, { obj: cat, p: [0, 5, 16], c: '#ffd28a', s: 6 }, { obj: cat, p: [0, 5, -13], c: '#ffd28a', s: 6 },
      { obj: tug, p: [0, 11.8, -0.95], c: '#ff4a38', s: 5 }, { obj: tug, p: [0, 9.4, 3], c: '#ffe9c0', s: 5, r: 32, k: 1 },
    ]);
    [ship, tug, ...movers].forEach(o => Mat.afloat(o).rotation.order = 'YXZ'); scene.add(ship, tug, ...movers);
    const tugPos = {};

    // foam hugging the hull
    const foamU = { uFog: world.U.uFog, uTime: world.U.uTime, uSwell: world.U.uSwell, uSea: world.U.uSea, uShore: world.U.uShore, uShoreOn: world.U.uShoreOn, uS: { value: 0 }, uBow: { value: 0 }, uTug: { value: 0 }, uAst: { value: 0 }, uL: { value: 1 } };
    const NOISE = `float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}`;
    const foam = new T.Mesh(new T.PlaneGeometry(130, 300, 22, 50).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: foamU,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8, vertexShader: World.WAVE_GLSL + 'uniform float uTime;varying float far;varying vec2 p;void main(){p=vec2(position.x,-position.z);vec4 w=modelMatrix*vec4(position,1.);w.y+=wave(w.xz,uTime);far=distance(w.xyz,cameraPosition);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: NOISE + `varying vec2 p;varying float far;uniform float uFog,uTime,uS,uBow,uTug,uAst,uL;void main(){float t=clamp((p.y+97.)/190.,0.,1.);
        float w=15.*(t>.7?1.-pow((t-.7)/.3,1.5):1.);float past=max(p.y-93.,-97.-p.y);float d=max(abs(p.x)-w,past);
        vec2 f=vec2(0.,uTime*uS*6.);float n=vn((p+f)*vec2(.28,.12))*.45+vn(p*.55+p.yx*.21+f*.4)*.33+vn(p*1.3-p.yx*.4+f)*.22;
        float width=1.+uS*(1.5+10.*(1.-t)*.6+5.*smoothstep(.72,.98,t));float a=smoothstep(width,0.,d)*step(-3.,d)*smoothstep(.25,.75,n+.12)*min(1.,uS*1.7);
        float jb=uBow*sign(-p.x)>0.?1.:0.;float J=abs(uBow)*jb*exp(-pow((p.y-70.)/(5.+max(0.,d)*.3),2.))*smoothstep(38.,0.,d)*step(-2.,d);
        a+=J*smoothstep(.3,.7,vn(p*.3+vec2(uTime*2.*sign(uBow),uTime)))*.9;
        float A=uAst*exp(-pow(p.x/(13.+max(0.,-p.y-90.)*.1),2.))*smoothstep(-150.,-100.,p.y)*smoothstep(-20.,-95.,p.y)*step(-2.,d+3.);a+=A*smoothstep(.35,.7,vn(p*.25+uTime))*.8;
        gl_FragColor=vec4(vec3(.93,.97,.96)*uL,clamp(a,0.,.92)*exp(-uFog*uFog*far*far));      // the fog hides it, as it hides the ship
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    foam.position.y = 0.28; foam.renderOrder = 2; scene.add(foam); world.noReflect.push(foam);

    // wake ribbon
    const WN = 130, wakeG = new T.BufferGeometry(), wp = new Float32Array(WN * 2 * 3), wa = new Float32Array(WN * 2), wuv = new Float32Array(WN * 4), wi = [];
    for (let i = 0; i < WN - 1; i++) wi.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    wakeG.setIndex(wi); wakeG.setAttribute('position', new T.BufferAttribute(wp, 3)); wakeG.setAttribute('a', new T.BufferAttribute(wa, 1)); wakeG.setAttribute('uv', new T.BufferAttribute(wuv, 2));
    const wake = new T.Mesh(wakeG, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: foamU,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, vertexShader: World.WAVE_GLSL + 'uniform float uTime;attribute float a;varying float far,k;varying vec2 u;void main(){k=a;u=uv;vec4 w=modelMatrix*vec4(position,1.);w.y+=wave(w.xz,uTime);far=distance(w.xyz,cameraPosition);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: NOISE + `varying float far,k;varying vec2 u;uniform float uFog,uTime,uL;void main(){float e=abs(u.x-.5)*2.;float n=vn(vec2(u.x*9.+u.y*.03,u.y*.09))*.42+vn(vec2(u.x*17.-u.y*.05,u.y*.21)+uTime*.15)*.33+vn(vec2(u.x*37.+u.y*.11,u.y*.6))*.25;
        float s=smoothstep(1.,.75,e)*(.35+.65*smoothstep(.35,.95,e))+.5*exp(-e*e*18.);gl_FragColor=vec4(vec3(.9,.96,.95)*uL,clamp(k*s*smoothstep(.28,.78,n),0.,.85)*exp(-uFog*uFog*far*far));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    wake.frustumCulled = false; wake.position.y = 0.2; wake.renderOrder = 1; scene.add(wake); world.noReflect.push(wake);
    let trail = [];

    // predicted hull outlines
    const gp = new Float32Array(5 * 12 * 2 * 3), ghostG = new T.BufferGeometry(); ghostG.setAttribute('position', new T.BufferAttribute(gp, 3));
    const ghost = new T.LineSegments(ghostG, new T.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, fog: false })); ghost.frustumCulled = false; ghost.renderOrder = 4; scene.add(ghost); world.noReflect.push(ghost);
    // mooring lines and tow line
    const linesG = new T.BufferGeometry(); linesG.setAttribute('position', new T.BufferAttribute(new Float32Array(7 * 2 * 3), 3));
    const lines = new T.LineSegments(linesG, new T.LineBasicMaterial({ color: '#f2ead2' })); lines.frustumCulled = false; scene.add(lines);

    /* state */
    let s = S.create(0), mode = 'menu', choosing = false, paused = false, cam = 0, yaw = 0, pitch = 0.3, zoom = 1, chaseYaw = 0, clock = 0, wall = 0, speed = 1, shake = 0, path = [], outline = true, frame = 0, msgUntil = 0;
    try { outline = localStorage.getItem('trondheim-port-outline') !== 'off'; } catch (e) {}
    const keys = {}, holds = { bow: 0, tug: 0 }, SPEEDS = [0.1, 0.5, 1, 2, 5];      // `clock` runs with the ship, `wall` with the player's watch

    const say = (who, text, hold = 0) => { if (!hold && wall < msgUntil) return; $('who').textContent = who; $('msg').textContent = text; if (hold) msgUntil = wall + hold; };
    const PHASE = n => s.route.say[n] || ['Pilot', 'Line up parallel with the quay, stop the engine and push her in with ' + (big().own ? 'the thrusters at bow and stern.' : 'the bow thruster and the tug.')];

    const boat = () => s.route.boat;                       // the tug, on the trip where you drive her yourself
    const big = () => S.shipOf(s), size = () => boat() ? 1 : big().size || 1;      // the ship you sail, and how far the cameras stand back from her compared with a 200 metre ship
    const free = () => !!s.route.roam, mine = () => boat()?.launch ? launch : tug;      // no goal, or the passenger boat with one
    let hornOff = 0; const toot = () => { if (paused) return; const sec = boat() ? 0.9 : 1.8; Sound.horn(sec, boat() ? 170 : 78); $('horn').classList.add('on'); clearTimeout(hornOff); hornOff = setTimeout(() => $('horn').classList.remove('on'), sec * 1000 + 300); };
    function resetView() { trail = []; ship.visible = !boat(); nord.visible = !boat() && s.route.ship === 'nordlys'; apex.visible = !boat() && s.route.ship === 'apex'; if (apex.visible && !apex.children.length) apex.add(Mat.afloat(Apex.build()));      // she has so many parts that she is only built when you sail her
      cargo.visible = !boat() && !big().own; oiler.visible = s.route.ship === 'tanker'; boxes.visible = !oiler.visible; { const k = boat()?.scale; tug.scale.setScalar(k || 1); foam.scale.set(...((boat() || big()).foam || (k ? [0.36 * k, 1, 0.143 * k] : [1, 1, 1]))); const g = s.route.goal; world.berth.scale.set(...(g ? [0.115, 1, 0.24] : [big().L / 200, 1, big().B / 30])); world.arrow.scale.setScalar(g ? 0.3 : size()); } lean = 0; quietAt = wall + 16; yaw = 0; pitch = 0.3; zoom = 1; chaseYaw = s.psi; for (const k in tugPos) delete tugPos[k]; Object.assign(tugPos, s.route.tugWait, s.trip && !boat() ? { x: s.x - Math.sin(s.psi) * 170, z: s.z + Math.cos(s.psi) * 170, psi: s.psi } : {}); world.useRoute(s.route);
      movers.forEach(m => m.visible = false); s.traffic.forEach((m, i) => { m.mesh = craft[s.route.traffic[i].kind]; m.mesh.visible = true; }); tug.visible = mine() === tug && (boat() || !big().own); if (mine() === launch) launch.visible = true; msgUntil = 0; world.setSky(s.level.sky); world.setSea(s.level.wind, s.level.swell); foamU.uL.value = { golden: 0.8, fjord: 1, midsummer: 0.8, aurora: 0.3, sunrise: 0.95, midday: 1, sunset: 0.75 }[s.level.sky.split('+')[0]] * ({ fog: 0.85, thick: 0.8, storm: 0.72 }[s.level.sky.split('+')[1]] || 1); }
    /** The plate on the control panel: who you are sailing. */
    function nameplate() { const [a, b] = boat() ? boat().launch ? ['Munkholmen', 'Tourist boat'] : ['Tugboat', 'Trondheim port'] : { nordlys: ['MS Nordlys', 'Hurtigruten'], apex: ['Celebrity Apex', 'Cruise ship'], tanker: ['Fjordglimt', 'Oil tanker'] }[s.route.ship] || ['Nordhavn', 'Container ship']; $('shipName').textContent = a; $('shipKind').textContent = b; }
    function start(i, saved, trip) {
      s = S.create(i, trip); if (saved) Object.assign(s, saved); path = S.predict(s);
      mode = 'play'; layout(); resetView(); drawer(false); nameplate(); setPaused(false); setSpeed(1); setView(0); holds.bow = holds.tug = 0;
      $('menu').hidden = $('trip').hidden = $('end').hidden = true; $('hud').hidden = false; document.activeElement?.blur?.(); Sound.start(); hud(true);
    }
    /** The picture behind the menus: a ship off the Turistkai, or further out in a storm, because the big waves die down near land. In Explore it is the vessel, hour and weather picked there. */
    function backdrop(pick) { s = S.create(S.LEVELS.findIndex(l => l.route === 'tug'), { boat: 'container', time: 'midday', weather: 'clear', place: 'fjord', seed: 0.5, ...pick }); if (!pick) s.level.sky = 'golden'; Object.assign(s, pick?.weather === 'storm' ? { x: 550, z: -1750 } : { x: 170, z: -860 }, { psi: 0.12, u: 3 }); resetView(); }
    function menu() { mode = 'menu'; choosing = false; setPaused(false); backdrop(); showLevels(true); $('menu').hidden = false; $('trip').hidden = $('end').hidden = $('hud').hidden = true; Sound.quiet(); }
    function finish() {
      mode = 'end'; Sound.quiet();
      const won = s.status === 'won', r = s.result, id = s.level.id;
      if (won) { Sound.horn(2.6); if (!(best[id] >= r.total)) { best[id] = r.total; try { localStorage.setItem('harbour-pilot-best', JSON.stringify(best)); } catch (e) {} } }
      setTimeout(() => {
        if (mode !== 'end') return;
        $('endTitle').textContent = won ? ['', s.route.leave ? 'Out at sea' : 'All fast', 'Well handled', s.route.leave ? 'Perfect departure' : 'Perfect landing'][r.stars] : 'Passage over';
        $('endText').textContent = won ? s.route.leave ? `Celebrity Apex is out on ${s.route.leave.name} after ${mmss(s.t)}. The pilot climbs down to the pilot boat and waves you off.` : `${s.route.goal ? s.route.rough ? 'Everybody is safely home. Landed at' : 'Landed your passengers on' : 'Moored at'} ${s.route.berth.name} in ${mmss(s.t)}, touching the ${s.route.goal ? 'pier' : 'quay'} at ${(s.maxTouch * S.KN).toFixed(1)} knots.` : s.reason;
        $('stars').hidden = !won;
        $('stars').innerHTML = won ? [1, 2, 3].map(n => `<svg viewBox="0 0 24 24" class="${n <= r.stars ? 'on' : ''}"><path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z"/></svg>`).join('') : '';
        $('endTable').innerHTML = won ? [[s.route.goal ? 'Happy passengers' : 'Hull condition', r.hull, 400], ['Time', r.time, s.route.leave ? 400 : 300], [s.route.leave ? 'Gentle with the pier' : 'Soft landing', r.touch, 200], ...(s.route.leave ? [] : [['Position in berth', r.place, 100]]), ...(r.fines ? [['Speeding and buoys', -r.fines]] : []), ['Total', r.total]].map(([a, b, m]) => `<tr><td>${a}</td><td>${b}${m ? ' of ' + m : ''}</td></tr>`).join('') : '';
        const more = won && S.LEVELS[s.levelIndex + 1] && S.LEVELS[s.levelIndex + 1].route !== 'tug';
        $('endActs').innerHTML = (more ? '<button class="main" data-a="next">Next level</button>' : '') + `<button ${more ? '' : 'class="main"'} data-a="again">Try again</button><button data-a="menu">Menu</button>`;
        $('end').hidden = false; $('endActs').firstChild.focus();
      }, won ? 3200 : 2000);
    }
    const mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');

    /* input */
    const NAMES = { '-3': 'Full astern', '-2': 'Half astern', '-1': 'Slow astern', 0: 'Stop', 1: 'Dead slow ahead', 2: 'Slow ahead', 3: 'Half ahead', 4: 'Full ahead' };
    const SHORT = ['Full', 'Half', 'Slow', 'Stop', 'Dead', 'Slow', 'Half', 'Full'];
    $('tele').innerHTML = S.ORDERS.map((o, i) => `<button data-o="${o}" class="key" aria-label="${NAMES[o]}">${SHORT[i]}</button>`).join('');
    const mark = (box, on) => { for (const b of $(box).children) if (!b.id) { b.classList.toggle('on', on(b)); b.setAttribute('aria-pressed', on(b)); } };
    const lamp = (id, v) => { $(id).classList.toggle('on', v); $(id).setAttribute('aria-pressed', v); };
    function setView(n) { cam = n; yaw = 0; pitch = cam === 1 ? 0 : 0.3; zoom = 1; mark('views', b => +b.dataset.v === n); const side = $('views').querySelector('[data-v="3"]'), afloat = boat() || free(); side.textContent = afloat ? 'Beside' : 'Quay'; side.title = afloat ? 'Watch her from the side (4)' : 'Watch her from the quay (4)'; }
    /** The outlines of where she is heading, on the water and on the map. */
    function setOutline(v) { outline = v; lamp('outOn', v); lamp('outOff', !v); try { localStorage.setItem('trondheim-port-outline', v ? 'on' : 'off'); } catch (e) {} }
    function setSpeed(x) { speed = x; mark('time', b => +b.dataset.x === x); }
    function setPaused(v) { paused = v; document.body.classList.toggle('paused', v); lamp('pause', v); lamp('resume', !v); $('pauseS').innerHTML = $(v ? 'resume' : 'pause').querySelector('svg').outerHTML; $('pauseS').setAttribute('aria-label', v ? 'Resume' : 'Pause'); $('pauseS').className = 'key small ' + (v ? 'green on' : 'red'); }
    /** On small screens view, speed and outline wait behind the button "View, speed". */
    function drawer(v) { document.body.classList.toggle('more', v); $('more').setAttribute('aria-expanded', v); $('more').classList.toggle('on', v); }
    const faster = d => setSpeed(SPEEDS[clamp(SPEEDS.indexOf(speed) + d, 0, SPEEDS.length - 1)]);
    const pause = v => { if (mode !== 'play' || v === paused) return; setPaused(v ?? !paused); if (paused) { Sound.quiet(); say('Paused', 'Press P to carry on.', 0.01); } else { msgUntil = 0; say(...PHASE(s.phase)); } };
    const order = d => { s.order = clamp(s.order + d, -3, 4); };
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || mode !== 'play') return;
      const k = e.code; if (/^(Space|Arrow)/.test(k)) e.preventDefault();
      if (e.repeat) return; keys[k] = true;
      if (k === 'Escape' && document.body.classList.contains('more')) return drawer(false);
      if (k === 'KeyP' || k === 'Escape') return pause();
      if (k === 'KeyR') return start(s.levelIndex, null, s.trip);
      if (k === 'KeyO') { Sound.toggle(); return; }
      if (k === 'KeyM') return mapSize();
      if (e.key === '+' || e.key === '=') return zoomStep(1 / 1.6);
      if (e.key === '-') return zoomStep(1.6);
      if (k === 'KeyL') return flip();
      if (k === 'KeyV') return setView((cam + 1) % 4);
      if (/^(Digit|Numpad)[1-4]$/.test(k)) return setView(+k.slice(-1) - 1);
      if (k === 'Comma') return faster(-1);
      if (k === 'Period') return faster(1);
      if (paused) return;
      if (k === 'KeyW' || k === 'ArrowUp') order(1);
      if (k === 'KeyS' || k === 'ArrowDown') order(-1);
      if (k === 'Space') s.rudderOrder = 0;
      if (k === 'KeyH') toot();
    });
    addEventListener('keyup', e => { keys[e.code] = false; });
    addEventListener('blur', () => { for (const k in keys) keys[k] = false; holds.bow = holds.tug = 0; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
    $('tele').onclick = e => { const b = e.target.closest('button'); if (b && !paused) { s.order = +b.dataset.o; b.blur(); } };
    $('helm').oninput = e => { s.rudderOrder = +e.target.value * Math.PI / 180; }; $('helm').onchange = e => e.target.blur();
    for (const b of document.querySelectorAll('.hold')) {
      const k = b.dataset.k; b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); holds[k] = +b.dataset.v; };
      b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => { holds[k] = 0; }; b.oncontextmenu = e => e.preventDefault();
    }
    const tap = (id, f) => { $(id).onclick = e => { f(); e.currentTarget.blur(); }; };
    const mapSize = () => { const big = document.body.classList.toggle('split'), t = big ? 'Fold map away' : 'Enlarge map'; layout(); $('size').setAttribute('aria-expanded', big); $('size').setAttribute('aria-label', t); $('size').title = t + ' (M)'; drawChart(); }; tap('size', mapSize);
    const flip = (v = !outline) => { setOutline(v); drawChart(); }; tap('outOn', () => flip(true)); tap('outOff', () => flip(false)); setOutline(outline);
    tap('horn', toot); tap('pause', () => pause(true)); tap('resume', () => pause(false)); tap('pauseS', () => pause());
    $('views').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { setView(+b.dataset.v); b.blur(); drawer(false); } };      // pressing the same one again looks straight ahead
    $('time').addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (b) { setSpeed(+b.dataset.x); if (paused) pause(false); b.blur(); drawer(false); } });
    tap('more', () => drawer(!document.body.classList.contains('more')));
    addEventListener('pointerdown', e => { if (!e.target.closest('#extra,#more')) drawer(false); }, true);      // a press anywhere else shuts it
    levels.onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) S.LEVELS[b.dataset.i].route === 'tug' ? planTrip() : start(+b.dataset.i); };
    $('endActs').onclick = e => { const a = e.target.dataset.a; if (a === 'next') start(s.levelIndex + 1); else if (a === 'again') start(s.levelIndex); else if (a === 'menu') menu(); };
    const view = $('view'), ptrs = new Map(); let pinch = 0;
    view.onpointerdown = e => { ptrs.set(e.pointerId, [e.clientX, e.clientY]); view.setPointerCapture(e.pointerId); };
    view.onpointerup = view.onpointercancel = e => { ptrs.delete(e.pointerId); pinch = 0; };
    view.onpointermove = e => {
      const p = ptrs.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom = clamp(zoom * pinch / d, 0.35, 2.4); pinch = d; return; }
      yaw -= dx * 0.005; pitch = clamp(pitch + dy * 0.004, cam === 1 ? -0.5 : 0.06, cam === 1 ? 0.7 : 1.35);
    };
    view.addEventListener('wheel', e => { e.preventDefault(); zoom = clamp(zoom * Math.exp(e.deltaY * 0.001), 0.35, 2.4); }, { passive: false });

    /* Explore: pick a boat, the hour, the weather and a place. What was picked last is kept. */
    const X = S.EXPLORE, wish = { boat: 'container', time: 'midday', weather: 'clear', place: 'pir1' }; try { const o = JSON.parse(localStorage.getItem('harbour-pilot-trip-2')) || {}; for (const [k, l] of [['boat', X.boats], ['time', X.times], ['weather', X.weathers], ['place', X.places]]) if (l.some(q => q[0] === o[k])) wish[k] = o[k]; } catch (e) {}
    const fits = p => !p[3] || !!p[3][X.boats.find(q => q[0] === wish.boat)[4] || wish.boat];
    function drawTrip() {
      if (!fits(X.places.find(p => p[0] === wish.place))) wish.place = X.places.find(fits)[0];
      const pick = (k, [id, name, note], off) => `<button type="button" data-k="${k}" data-id="${id}" aria-pressed="${wish[k] === id}" ${off ? 'disabled' : ''}><b>${name}</b>${off ? '<span>Too small for her</span>' : note ? `<span>${note}</span>` : ''}</button>`, set = (id, html) => { $(id).innerHTML = html; };
      set('tripBoat', X.boats.map(q => pick('boat', q)).join('')); set('tripTime', X.times.map(q => pick('time', q)).join('')); set('tripWeather', X.weathers.map(q => pick('weather', q)).join(''));
      for (const [id, shore] of [['tripShore', 1], ['tripSea', 0]]) set(id, X.places.filter(p => p[2] === shore).map(p => pick('place', p.slice(0, 2), !fits(p))).join(''));
    }
    function planTrip() { if (mode !== 'menu') menu(); choosing = true; backdrop(wish); drawTrip(); $('menu').hidden = true; $('trip').hidden = false; $('trip').scrollTop = 0; $('tripGo').focus({ preventScroll: true }); }
    $('trip').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b || b.disabled) return; const { k, id } = b.dataset; wish[k] = id; if (k !== 'place') backdrop(wish); drawTrip(); $('trip').querySelector(`[data-k="${k}"][data-id="${id}"]`).focus({ preventScroll: true }); });
    $('tripBack').onclick = menu;
    /* The same places on a map, for those who do not know the city. The names stand a little to the side (screen pixels), because the piers lie close together. */
    const ASIDE = { pir1: [-16, -50], pir2: [6, -50], dora1: [36, 52], dora2: [-22, 52], turistkai: [-78, -16], ravnkloa: [-24, 40], fagervika: [14, -36], ladehammeren: [0, -36], ladekaia: [-20, -36], ila: [0, 38], munkholmen: [0, -38], rig: [0, -46] }, atlas = Chart.create($('tripChart'));
    function drawAtlas() {
      const no = X.places.filter(p => !fits(p)).length; $('tripMapNote').textContent = no ? `Pick a place. The grey ones are too small for ${X.boats.find(b => b[0] === wish.boat)[1].replace(/^(Oil|Container)/, w => 'the ' + w.toLowerCase())}.` : 'Pick a place.';
      const box = $('sheet').firstElementChild, at = atlas.overview(S.ROUTES.tug, [-2750, -3200, 2800, 1050], box.clientWidth, box.clientHeight), g = $('tripChart').getContext('2d'), spots = X.places.filter(p => p[3]);
      for (const [id, , , starts] of spots) { const on = wish.place === id, ok = fits([0, 0, 0, starts]), [u, v] = at(...starts.tug), [a, c] = ASIDE[id]; if (ok) { g.fillStyle = '#e2571f40'; g.beginPath(); g.arc(u, v, on ? 20 : 14, 0, 7); g.fill(); } g.strokeStyle = '#2b3438'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(u, v); g.lineTo(u + a, v + c); g.stroke(); g.fillStyle = ok ? '#e2571f' : '#a8a294'; g.beginPath(); g.arc(u, v, on ? 8 : 6, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
      $('pins').innerHTML = spots.map(p => { const [u, v] = at(...p[3].tug), [a, c] = ASIDE[p[0]], ok = fits(p); return `<button type="button" data-id="${p[0]}" style="left:${u + a}px;top:${v + c}px" aria-pressed="${wish.place === p[0]}" ${ok ? '' : 'disabled title="Too small for this ship"'}>${p[1]}</button>`; }).join('');
    }
    function showAtlas(open) { $('tripMap').hidden = !open; $('trip').inert = open; if (!open) return $('tripMapOpen').focus(); drawAtlas(); const b = $('pins').querySelector('[aria-pressed=true]') || $('pins').querySelector(':enabled'), q = $('sheet'); q.scrollLeft = b.offsetLeft - q.clientWidth / 2; q.scrollTop = b.offsetTop - q.clientHeight / 2; b.focus({ preventScroll: true }); }
    $('tripMapOpen').onclick = () => showAtlas(true); $('tripMapClose').onclick = () => showAtlas(false); $('pins').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { wish.place = b.dataset.id; drawTrip(); showAtlas(false); } };
    addEventListener('resize', () => { if (!$('tripMap').hidden) drawAtlas(); });
    $('tripGo').onclick = () => { try { localStorage.setItem('harbour-pilot-trip-2', JSON.stringify(wish)); } catch (e) {} const i = S.LEVELS.findIndex(l => l.route === 'tug'), trip = { ...wish, seed: Math.random() }; start(i, null, trip); };
    { const t = $('trip'), over = () => $('tripActs').classList.toggle('over', t.scrollHeight - t.scrollTop - t.clientHeight > 20); t.addEventListener('scroll', over, { passive: true }); const o = new ResizeObserver(over); o.observe(t); o.observe(t.firstElementChild); }
    addEventListener('keydown', e => { if (e.code !== 'Escape' || $('trip').hidden) return; if (!$('tripMap').hidden) showAtlas(false); else menu(); });
    tap('leave', () => free() ? planTrip() : menu());

    /* chart: see chart.js */
    const chart = Chart.create($('chart')), drawChart = () => { chart.draw(s, outline ? path : []); $('locate').hidden = !chart.loose; $('zin').disabled = chart.closest; $('zout').disabled = chart.widest; };
    let settle = 0; const zoomChart = (f, u, v) => { chart.zoom(f, u, v); drawChart(); clearTimeout(settle); settle = setTimeout(drawChart, 160); };
    const zoomStep = f => { if (calm.matches) return zoomChart(f); let t0 = 0, done = 0; const step = t => { t0 = t0 || t; const q = Math.min(1, (t - t0 + 16) / 180); zoomChart(f ** (q - done)); done = q; if (q < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
    tap('zin', () => zoomStep(1 / 1.6)); tap('zout', () => zoomStep(1.6));
    { const c = $('chart'); let id = null, px = 0, py = 0, two = null, gap = 0;      // drag the map to look around; wheel or two fingers to zoom
      const spot = (x, y) => { const b = c.getBoundingClientRect(); return [x - b.left - b.width / 2, y - b.top - b.height / 2]; };
      c.addEventListener('wheel', e => { e.preventDefault(); zoomChart(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0018), ...spot(e.clientX, e.clientY)); }, { passive: false });
      c.addEventListener('pointerdown', e => { if (id !== null && e.pointerId !== id && !two) { two = { id: e.pointerId, x: e.clientX, y: e.clientY }; gap = Math.hypot(two.x - px, two.y - py); c.setPointerCapture(e.pointerId); } });
      const pinched = e => { if (!two || e.pointerId !== id && e.pointerId !== two.id) return false; if (e.pointerId === id) { px = e.clientX; py = e.clientY; } else { two.x = e.clientX; two.y = e.clientY; } const d = Math.max(20, Math.hypot(two.x - px, two.y - py)); zoomChart(gap / d, ...spot((px + two.x) / 2, (py + two.y) / 2)); gap = d; return true; };
      c.onpointerdown = e => { if (e.button || id !== null) return; id = e.pointerId; px = e.clientX; py = e.clientY; c.setPointerCapture(id); };
      c.onpointermove = e => { if (pinched(e)) return; if (e.pointerId !== id || e.clientX === px && e.clientY === py) return; chart.drag(e.clientX - px, e.clientY - py); px = e.clientX; py = e.clientY; drawChart(); };
      c.onpointerup = c.onpointercancel = c.onlostpointercapture = e => { if (two && e.pointerId === two.id) two = null; else if (e.pointerId === id) { id = null; if (two) { id = two.id; px = two.x; py = two.y; two = null; } } };
      tap('locate', () => { chart.follow(); drawChart(); }); }

    /* instruments */
    const heading = () => String(Math.round(((s.psi * 180 / Math.PI) % 360 + 360) % 360) % 360).padStart(3, '0');
    /** Numbers like on an old digital clock. The unlit parts show faintly; `pad` is how many figures the window has. */
    const BARS = ['M1.6.4H9.4L7.4 2.6H3.6z', 'M10 1.1V9.3L9 10 7.8 8.8V3.2z', 'M10 18.9V10.7L9 10 7.8 11.2V16.8z', 'M1.6 19.6H9.4L7.4 17.4H3.6z', 'M1 18.9V10.7L2 10 3.2 11.2V16.8z', 'M1 1.1V9.3L2 10 3.2 8.8V3.2z', 'M2.6 10L3.7 8.9H7.3L8.4 10 7.3 11.1H3.7z'];
    const LIT = [[0, 1, 2, 3, 4, 5], [1, 2], [0, 1, 6, 4, 3], [0, 1, 6, 2, 3], [5, 6, 1, 2], [0, 5, 6, 2, 3], [0, 5, 6, 4, 2, 3], [0, 1, 2], [0, 1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 5, 6]];
    function digits(num, pad = 0, unit = '') {
      let x = 0, h = ''; for (const c of String(num).padStart(pad)) { if (c === '.') { h += `<path d="M${x + 0.2} 17.2h2.4v2.4h-2.4z"/>`; x += 3.2; continue; } BARS.forEach((d, i) => { h += `<path ${c !== ' ' && LIT[c].includes(i) ? '' : 'class="dim" '}transform="translate(${x})" d="${d}"/>`; }); x += 12; }
      return `<b role="img" aria-label="${num}${unit}"><svg class="seg" viewBox="0 0 ${x - 1} 20" style="width:${(x - 1) / 20}em">${h}</svg>${unit ? `<i${unit === '°' ? ' class="up"' : ''}>${unit}</i>` : ''}</b>`;
    }
    let shown = '';
    function hud(force) {
      const btn = $('tele').children; S.ORDERS.forEach((o, i) => btn[i].classList.toggle('on', o === s.order)); $('orderName').textContent = NAMES[s.order];
      const deg = Math.round(s.rudder * 180 / Math.PI); $('rudName').textContent = deg === 0 ? 'Midships' : Math.abs(deg) + '° ' + (deg < 0 ? 'port' : 'stbd');
      $('needle').style.setProperty('--at', 0.5 + s.rudder / 0.611 * 0.5); if (document.activeElement !== $('helm')) $('helm').value = Math.round(s.rudderOrder * 180 / Math.PI);
      const tugOk = S.hasTug(s) || !!boat(); $('tugName').textContent = !tugOk ? 'No tug yet' : Math.abs(s.u) > (boat() ? 9 : 2.6) ? 'Too fast' : 'Ready';
      for (const b of document.querySelectorAll('.hold')) { b.classList.toggle('on', s[b.dataset.k] === +b.dataset.v); if (b.dataset.k === 'tug') b.disabled = !tugOk; }
      const kn = s.u * S.KN, over = s.route.limited(s) && S.speedKn(s) > S.SPEED_LIMIT + 0.2, d = S.docking(s);
      const wrel = Math.atan2(s.wind.x, -s.wind.z) - s.psi;
      let h = `<div class="${over ? 'bad' : ''}">${digits(Math.abs(kn).toFixed(1), 4)}${kn < -0.05 ? 'kn astern' : 'knots'}</div>`;
      if (d.near) {
        const f = (q, n) => { const c = q.closing * S.KN; return `<div class="${q.d < 40 && c > 0.55 ? 'bad' : q.d < 6 ? 'good' : ''}">${digits(Math.max(0, q.d).toFixed(q.d < 20 ? 1 : 0), q.d < 20 ? 4 : 3, 'm')}<span>${n} ${Math.abs(c) < 0.05 ? 'steady' : (c > 0 ? 'in ' : 'out ') + Math.abs(c).toFixed(1) + '<u> kn</u>'}</span></div>`; };
        h += f(d.bow, 'Bow') + f(d.stern, 'Stern') + (s.route.leave ? '' : `<div class="${Math.abs(d.along) <= s.route.berth.tol ? 'good' : ''}">${digits(Math.abs(d.along).toFixed(0), 3, 'm')}${Math.abs(d.along) < 5 ? 'centred' : d.ahead > 0 ? 'go ahead' : 'go astern'}</div>`);
      } else h += `<div>${digits(heading(), 3, '°')}heading</div><div><span class="wind"><svg id="windarrow" viewBox="0 0 20 20" style="transform:rotate(${wrel}rad)"><path d="M10 1l5 7h-3.5v11h-3v-11h-3.5z" fill="currentColor"/></svg>${digits(String(Math.round(s.wind.speed)).padStart(2, 0))}</span>wind m/s</div>`;
      if (!free()) h += `<div class="${s.hull < 40 ? 'bad' : ''}">${digits(Math.round(s.hull), 3, '%')}${boat() ? 'comfort' : 'hull'}</div>`;
      if (h !== shown) $('read').innerHTML = shown = h;
      const spot = free() && s.route.places[s.place], who = boat() ? 'Deckhand' : 'Pilot'; if (spot) quietAt = wall + 1; $('radio').classList.toggle('quiet', !!free() && !paused && wall > quietAt && wall > msgUntil);
      if (mode !== 'play' || paused) return;
      if (free()) { if (wall < quietAt) say(who, spot ? spot[3] : PHASE(0)[1]); return; }
      if (s.phase === 3 || d.near && !s.route.leave) {
        if (s.moor > 0.02) say('Mooring', `Lines going ashore, ${Math.round(s.moor * 100)}%.`);
        else if (d.inBox && s.order !== 0) say(who, 'You are alongside. Stop the engine so we can make fast.');
        else if (Math.abs(d.angle) > 25) say(who, 'Bring her parallel to the quay: push the bow and the stern in opposite directions.');
        else if (Math.abs(d.along) > s.route.berth.tol) say(who, `Move ${Math.round(Math.abs(d.along))} metres ${d.ahead > 0 ? 'ahead' : 'astern'} to get level with the berth.`);
        else if (Math.max(d.bow.d, d.stern.d) < 40 && Math.max(d.bow.closing, d.stern.closing) > 0.28) say(who, 'Too fast onto the quay. Push away until she comes in under half a knot.');
        else say(who, `Level with the berth. Push her ${d.side > 0 ? 'to starboard' : 'to port'}, bow and stern together, gently.`);
      } else if (over) say(PHASE(1)[0], `Slow down. The limit in the port is ${S.SPEED_LIMIT} knots.`);
      else say(...PHASE(s.phase));
    }

    function events() {
      for (const e of s.events.splice(0)) {
        if (e.type === 'won' || e.type === 'lost') { finish(); continue; }
        if (boat()) { if (e.type === 'hit' && s.route.goal) { Sound.thud(Math.min(1.5, e.force * 0.4)); shake = Math.min(0.7, e.force * 0.12); say('Deckhand', `We bumped into ${e.name}. The passengers did not like that: comfort is down to ${Math.round(s.hull)}%.`, 4); }
          else if (e.type === 'hit') { Sound.thud(Math.min(1.5, e.force * 0.25)); shake = Math.min(0.7, e.force * 0.08); say('Deckhand', e.name === 'the low bridge' ? 'Stop, we do not fit under there! Back off, we have to go round.' : e.name === 'the bridge' ? s.lifts.some(v => v > 0 && v < 0.9) ? 'Easy, that was the bridge. Give them time to lift it.' : 'We bumped into the bridge. Keep to the middle, between the lights.' : `We bumped into ${e.name}. The tyres took it.`, 3); }
          else if (e.type === 'phase') say(...PHASE(e.phase), 6);
          else if (e.type === 'roll') { shake = 0.35; say('Deckhand', `She is side on to the waves and rolling badly! Turn her stern to them. Comfort is down to ${Math.round(s.hull)}%.`, 4); }
          else if (e.type === 'shallow') say('Deckhand', e.at ? 'It is getting very shallow. There is a shoal right across the river ahead, so slow down.' : 'Only two metres of water here. Go slowly and keep to the west side, away from the flat rocks.', 5);
          else if (e.type === 'grounded') { Sound.thud(Math.min(1.2, 0.3 + e.force * 0.15)); shake = Math.min(0.6, 0.15 + e.force * 0.08); say('Deckhand', e.at ? 'We are touching the bottom. Nobody gets past this shoal, not even us. Go astern to get off.' : 'We are touching the bottom. Go astern and try the other side of the river.', 5); }
          else if (e.type === 'touch') Sound.thud(0.15); else if (e.type === 'lift') { Sound.horn(0.35, 300); say('Bridge keeper', 'I can see you. The bridge is lifting.', 4); }
          else if (e.type === 'edge') say('Deckhand', 'That is the edge of our chart. Turn back towards the harbour.', 4);
          else if (e.type === 'buoy') { Sound.clang(e.force / 6); shake = Math.min(0.6, e.jolt * 0.25); say('Deckhand', e.force > 4 ? 'We ran right into a buoy! Good thing they are made of steel.' : 'We bumped into a buoy. Its chain will pull it back.', 3); }
          continue; }
        if (e.type === 'hit') { Sound.thud(e.force); shake = Math.min(1, 0.3 + e.force * 0.5); $('flash').style.opacity = 0.35; setTimeout(() => $('flash').style.opacity = 0, 80); say('Chief mate', `We have hit ${e.name}.${free() || e.soft ? ' No harm done, but do take care.' : ` Hull at ${Math.round(s.hull)}%.`}`, 4); }
        if (e.type === 'edge') say('Pilot', 'That is the edge of our chart. Turn back towards the harbour.', 4);
        if (e.type === 'touch') Sound.thud(e.force * 0.4);
        if (e.type === 'shoal') say('Pilot', 'Shallow water ahead, too shallow for us. Turn away or stop her now.', 3);
        if (e.type === 'aground') { Sound.thud(0.5 + e.force * 0.4); shake = Math.min(1, 0.35 + e.force * 0.2); $('flash').style.opacity = 0.35; setTimeout(() => $('flash').style.opacity = 0, 80); say('Chief mate', 'We are aground on the shoal! Full astern, and keep the rudder amidships.', 4); }
        if (e.type === 'afloat') say('Chief mate', `She is afloat again. ${free() ? '' : `Hull at ${Math.round(s.hull)}%. `}Keep to the deep water.`, 4);
        if (e.type === 'buoy') { Sound.clang(e.force / 6); say(PHASE(1)[0], 'That was one of our buoys.', 4); }
        if (e.type === 'phase') { say(...PHASE(e.phase), 5); if (e.phase === 1 && !big().own) Sound.horn(0.5, 170); }
      }
    }

    /* placing things in 3D */
    const P = new T.Vector3(), look = new T.Vector3(), camPos = new T.Vector3(0, 100, 1800), camLook = new T.Vector3(); let snap = true, lastCam = -1;
    function place(dt) {
      const sin = Math.sin(s.psi), cos = Math.cos(s.psi), sea = (a, f) => world.wave(s.x + a * cos + f * sin, s.z + a * sin - f * cos, clock);
      const hl = big().L * 0.375, hw = big().B / 2, hB = sea(0, hl), hM = sea(0, 0), hS = sea(0, -hl), calm = Math.sin(clock * 0.5) * 0.002;
      ship.position.set(s.x, (hB + hM + hS) / 3 * 0.8, s.z);
      ship.rotation.set((hB - hS) / (2 * hl) * 1.1, -s.psi, (sea(hw, 0) - sea(-hw, 0)) / (2 * hw) * 0.7 + calm + clamp(s.r * s.u * 0.6, -0.04, 0.04));
      if (s.status === 'lost' && s.hull <= 0) { sinkT = Math.min(1, sinkT + dt * 0.12); ship.position.y -= sinkT * 7; ship.rotation.z += sinkT * 0.12; ship.rotation.x += sinkT * 0.02; } else sinkT = 0;
      [...boxes.userData.radars, ...oiler.userData.radars].forEach(r => r.rotation.y = clock * r.userData.w);
      foam.position.x = s.x; foam.position.z = s.z; foam.rotation.y = -s.psi;
      foamU.uS.value = clamp(Math.abs(s.u) / 6, 0, 1); foamU.uBow.value += (s.bow - foamU.uBow.value) * Math.min(1, dt * 3); foamU.uAst.value = clamp(-s.rpm, 0, 1);
      world.buoys.forEach((b, i) => { const q = s.buoys[i]; b.position.x = q.x; b.position.z = q.z; b.userData.heel = q; });
      Afloat.follow(s); s.traffic.forEach((m, i) => {                        // the others ride the swell too: the water under bow, stern and both sides tilts them
        const { L, B } = S.CRAFT[s.route.traffic[i].kind], n = Math.sin(m.psi), c = Math.cos(m.psi), at = (a, f) => world.wave(m.x + a * c + f * n, m.z + a * n - f * c, clock), l = L * 0.34, b = B * 0.42, f = at(0, l), a = at(0, -l);
        m.mesh.position.set(m.x, (f + a + at(0, 0)) / 3 + Math.sin(clock * 1.1 + i) * 0.12 + m.speed * 0.02, m.z);
        m.mesh.rotation.set(Math.atan2(f - a, 2 * l) + Math.sin(clock * 0.9 + i) * 0.004, -m.psi, Math.atan2(at(b, 0) - at(-b, 0), 2 * b) + Math.sin(clock * 0.7 + i * 2) * 0.008);
      });

      const me = mine(); if (boat()) Object.assign(tugPos, { x: s.x, z: s.z, psi: s.psi }); else if (mode !== 'menu') S.moveTug(tugPos, s, dt);
      me.position.set(tugPos.x, Math.sin(clock * 1.7) * 0.2 + world.wave(tugPos.x, tugPos.z, clock), tugPos.z); me.rotation.set(0, -tugPos.psi, 0);
      if (boat()) {                                          // she lifts her bow, leans into the turn and rides every wave
        const f = sea(0, 6), a = sea(0, -6), k = Math.min(1, dt * 3), big = s.level.swell > 2; let tip; tip = Math.max(0.12, s.level.swell * 0.052); lean += (s.r * s.u - lean) * k; me.position.y = (f + a + sea(0, 0)) / 3 + Math.sin(clock * 1.7) * 0.08 + Math.abs(s.u) * 0.03;
        me.rotation.x = clamp((f - a) / 12, -tip, tip) + clamp(s.u, -4, 13) * 0.0055; me.rotation.z = clamp((sea(3, 0) - sea(-3, 0)) / 6, -tip, tip) - clamp(lean * 0.035, -0.13, 0.13); heave += ((big ? me.position.y * 0.75 : 0) - heave) * Math.min(1, dt * 4);
      }
      for (const l of world.port.lifts || []) { const q = s.lifts ? s.lifts[l.id] : 0; const a = l.sg * q * q * (3 - 2 * q) * (l.max || 1.38); if (l.arm) l.turn.position.set(l.arm[0] * Math.cos(a) - l.arm[1] * Math.sin(a), l.arm[0] * Math.sin(a) + l.arm[1] * Math.cos(a), 0); else l.turn.rotation.z = a; }

      // wake
      const own = boat(), gap = own ? 3.6 : 7, aft = own ? own.stern || 11 * own.scale : big().L / 2 - 8, sx = s.x - sin * aft, sz = s.z + cos * aft, L = trail[0];
      if (!L || Math.hypot(sx - L.x, sz - L.z) > gap) { trail.unshift({ x: sx, z: sz, nx: cos, nz: sin, t: clock, k: clamp(Math.abs(s.u) / 5, 0, 1) * 0.9 + Math.abs(s.rpm) * 0.15, d: (L ? L.d : 0) + gap }); if (trail.length > WN) trail.pop(); }
      for (let i = 0; i < WN; i++) {
        const q = trail[Math.min(i, trail.length - 1)], age = clock - q.t, w = own ? 2.5 + age * 1.1 : 13 * (big().foam?.[0] || 1) + age * 1.5, x = i ? q.x : sx, z = i ? q.z : sz, o = i * 6;
        wp[o] = x - q.nx * w; wp[o + 2] = z - q.nz * w; wp[o + 3] = x + q.nx * w; wp[o + 5] = z + q.nz * w;
        const al = i >= trail.length - 1 ? 0 : q.k * Math.exp(-age / (own ? 9 : 17)) * Math.min(1, (WN - i) / 25); wa[i * 2] = wa[i * 2 + 1] = al; wuv[i * 4] = 0; wuv[i * 4 + 2] = 1; wuv[i * 4 + 1] = wuv[i * 4 + 3] = q.d;
      }
      wakeG.attributes.position.needsUpdate = wakeG.attributes.a.needsUpdate = wakeG.attributes.uv.needsUpdate = true;

      ghost.visible = mode === 'play' && outline; ghost.material.opacity = (own ? 1 : 0.7) * (cam === 3 ? Math.exp(-((world.U.uFog.value * camera.position.distanceTo(ship.position)) ** 2)) : 1);      // help for steering, so on board it shows through fog; someone on the quay sees no more of it than of the ship
      const outer = (own || big()).hull, HN = outer.length, up = own ? 0.5 : 1; ghostG.setDrawRange(0, path.length * HN * 2);
      if (ghost.visible) path.forEach((p, j) => { const H = S.hullAt(...p, outer); H.forEach((a, i) => { const b = H[(i + 1) % HN], o = (j * HN + i) * 6; gp[o] = a[0]; gp[o + 1] = up + world.wave(a[0], a[1], clock); gp[o + 2] = a[1]; gp[o + 3] = b[0]; gp[o + 4] = up + world.wave(b[0], b[1], clock); gp[o + 5] = b[1]; }); });
      ghostG.attributes.position.needsUpdate = true;

      // lines
      const la = linesG.attributes.position, set = (i, a, b) => { la.setXYZ(i * 2, ...a); la.setXYZ(i * 2 + 1, ...b); }, off = [0, -99, 0], at = (a, f, y) => [s.x + a * cos + f * sin, y, s.z + a * sin - f * cos];
      const fast = s.lines && mode !== 'menu', d = S.docking(s), pier = s.route.goal && s.route.berth;
      if (pier) [[8.5, 3], [6, -4], [-8.5, -3], [-6, 4]].forEach(([f, o], i) => { if (!fast) return set(i, off, off); const h = at(d.side * (f > 8 ? 1.4 : 2.8), f, 2.1 + me.position.y), q = S.atBerth(s.route, (h[0] - pier.x) * Math.cos(pier.dir) + (h[2] - pier.z) * Math.sin(pier.dir) + o * Math.sin(s.psi - pier.dir), -3.7); set(i, h, [q[0], 1.7, q[1]]); });
      if (pier) for (const i of [4, 5]) set(i, off, off); else
      [[92, 45], [90, 12], [60, -22], [-94, -40], [-92, -12], [-64, 22]].forEach(([f, o], i) => { if (!fast) return set(i, off, off); const l = big().L / 200, h = at(d.side * (f > 80 ? 5 : 14) * big().B / 30, f * l, 9.5); const B = s.route.berth, q = S.atBerth(s.route, (h[0] - B.x) * Math.cos(B.dir) + (h[2] - B.z) * Math.sin(B.dir) + o * l * Math.sin(s.psi - B.dir), -B.wall - 3), g = Math.sin(s.psi - B.dir) * f > 0, far = s.route.ship === 'apex' && (Math.abs(f) > 91.5 ? g ? [106, -22] : [-79, -46] : [(g ? 1 : -1) * (Math.abs(f) > 80 ? 42 : 24), -B.wall - 3]), e = far ? S.atBerth(s.route, ...far) : q; set(i, h, [e[0], 5.2, e[1]]); });      // the cruise ship is longer than the pier: her outer ropes go to the two posts in the water
      if (S.hasTug(s) && !big().own && s.tug && mode === 'play') { const sd = tugPos.side; set(6, at(sd * 15, -80, 8), [tugPos.x + Math.sin(tugPos.psi) * 12, 5, tugPos.z - Math.cos(tugPos.psi) * 12]); } else set(6, off, off);
      la.needsUpdate = true;
      world.arrow.visible = world.berth.visible = mode === 'play' && !free() && (!own || !!pier); if (s.route.leave) world.berth.visible = false; world.arrow.position.y = pier ? 22 + Math.sin(clock * 2) * 1.5 : (88 + Math.sin(clock * 2) * 5) * (0.35 + 0.65 * size()); world.arrow.rotation.y = clock; const bd = S.docking(s); world.berth.material.uniforms.uOk.value = bd.inBox ? 1 : 0;
    }
    let sinkT = 0, lean = 0, heave = 0, quietAt = 0, reach = 40;

    /* With the map unfolded, the 3D picture has the left two thirds of the screen (on an upright phone, the lower two thirds). While the map
       opens the picture slides over; only then is the canvas cut to size, which looks the same and saves drawing what the map covers. */
    let fold = 0, slide = 0, shape = '';
    const split = () => mode !== 'menu' && document.body.classList.contains('split'), wide = () => innerWidth >= innerHeight;
    function layout() { const w = split() && wide() ? innerWidth * 2 / 3 : innerWidth; const low = innerHeight < 500 && w >= 540; document.body.classList.toggle('low', low);      // a phone held sideways: one low row of controls
      document.body.classList.toggle('narrow', !low && w <= (innerWidth > 1200 ? 840 : 860)); const corner = !low && innerWidth >= 1160, dock = corner && !split(); document.body.classList.toggle('corner', corner); document.body.classList.toggle('dock', dock); document.body.classList.toggle('snug', w - (dock ? 241 : 0) <= 1000); document.body.classList.toggle('slim', !low && w <= 680); }
    function stage(dt) {
      const open = split(), side = wide(); fold = snap || !side || mode === 'menu' || calm.matches ? +open : clamp(fold + (open ? dt : -dt) / 0.5, 0, 1); slide = fold * fold * (3 - 2 * fold);
      const box = [side && fold === 1 ? Math.round(innerWidth * 2 / 3) : innerWidth, !side && open ? Math.round(innerHeight * 2 / 3) : innerHeight, quality, devicePixelRatio]; if (box.join() !== shape) { shape = box.join(); resize(box[0], box[1]); }
      return side ? innerWidth * (1 - slide / 3) : innerWidth;
    }

    /** How far the middle of the vessel lies below the middle of the picture (in heights of the picture), before the picture is moved for the console. */
    const ahead = new THREE.Vector3(), over = new THREE.Vector3(), spot = new THREE.Vector3();
    function middle(fov) {
      const b = boat(), H = b ? b : big(), L = H.L, B = H.B, top = b ? b.launch ? 5 : 11 * b.scale : { apex: 58, nordlys: 26 }[s.route.ship] || 42, S1 = Math.sin(s.psi), C1 = Math.cos(s.psi);
      ahead.subVectors(camLook, camPos).normalize(); over.set(0, 1, 0).addScaledVector(ahead, -ahead.y).normalize(); let lo = 9, hi = -9;
      for (const f of [-L / 2, L / 2]) for (const e of [-B / 2, B / 2]) for (const y of [0, top]) { spot.set(s.x + S1 * f + C1 * e, y + (b ? heave : 0), s.z - C1 * f + S1 * e).sub(camPos); const v = -spot.dot(over) / Math.max(spot.dot(ahead), 5); lo = Math.min(lo, v); hi = Math.max(hi, v); }
      const k = 0.5 / Math.tan(fov * Math.PI / 360); return clamp((lo + hi) / 2 * k, -0.3, 0.3);
    }
    const beside = () => mode !== 'menu' ? 0 : choosing ? vw > 700 ? $('trip').firstElementChild.offsetWidth : 0 : vw > 860 ? $('menu').firstElementChild.offsetWidth : 0;      // how much of the window the choices take on the left; the ship gets the rest
    function moveCamera(dt) {
      if (world.port.roof) world.port.roof.visible = !(mode === 'play' && cam === 2 && boat() && s.route.lifts.some(L => L.high && Math.hypot(L.at[0] - s.x, L.at[1] - s.z) < 62));      // from above, take the lid off the low bridge while she is under it
      const wideness = stage(dt), tall = clamp(1.15 * vh / wideness, 1, 2), view = mode === 'play' ? cam : -2, turn = dt * Math.max(1, mode === 'play' ? speed : 1);
      let fov = 50, ease = 1 - Math.exp(-dt * 4);
      if (mode === 'menu') {      // small boats are seen from close by, long ships from further off, so that each fills the space beside the choices
        const L = boat() ? boat().L * 1.25 : big().L, side = beside(), free = side ? (vw - side) / vh : choosing ? vw / vh * 0.85 : 9, k = L / 200 * Math.max(1, 0.98 / free), sway = Math.sin(clock * 0.1) * 14 * k;
        P.set(s.x - 165 * k, (boat() ? 4 : 9) + 21 * k, s.z - 185 * k + sway); look.set(s.x, boat() ? 2.5 : 20 * L / 200, s.z - 14 * k); ease = 1; fov = 46; }
      else if (mode === 'end' && boat()) { const a = chaseYaw + 2.4 + Math.sin(clock * 0.12) * 0.5, D = 40 * tall; P.set(s.x + Math.sin(a) * D, 11, s.z - Math.cos(a) * D); look.set(s.x, 3, s.z); ease = 1 - Math.exp(-dt * 1.2); }
      else if (mode === 'end') { const a = clock * 0.09; const D = s.route.berth.dir, k = size() * tall, e = Math.sin(a) * 270 * k, f = Math.max(60, 200 + Math.cos(a) * 60) * k; P.set(s.x + e * Math.cos(D) - f * Math.sin(D), 95 * size(), s.z + e * Math.sin(D) + f * Math.cos(D)); look.set(s.x, 12, s.z); ease = 1 - Math.exp(-dt * 0.9); }
      else if (boat() && cam !== 2) {
        const rush = clamp(s.u / 13, 0, 1); chaseYaw += Math.atan2(Math.sin(s.psi - chaseYaw), Math.cos(s.psi - chaseYaw)) * (1 - Math.exp(-turn * 2.6));
        if (cam === 0) {
          const a = chaseYaw - yaw, full = (40 + 12 * rush) * zoom * tall, c = Math.cos(pitch); let D = full;       // in the narrow river she stays close, so no house gets in the way
          while (D > 20 && [1, 0.7].some(k => s.route.dry(s.x - Math.sin(a) * c * D * k, s.z + Math.cos(a) * c * D * k))) D -= 5;
          reach = snap || lastCam !== view ? D : reach + (D - reach) * (1 - Math.exp(-dt * (D < reach ? 5 : 1.5))); D = reach; P.set(s.x - Math.sin(a) * c * D, Math.sin(pitch) * D + 3.5 + heave, s.z + Math.cos(a) * c * D); look.set(s.x + Math.sin(a) * 9, 4 + heave, s.z - Math.cos(a) * 9); fov = 50 + 10 * rush; ease = 1; }
        else if (cam === 1) { const me = mine(); me.updateMatrixWorld(); me.localToWorld(P.set(...(boat().eye || [0, 8.7, -6.6]))); const a = s.psi - yaw; look.set(P.x + Math.sin(a) * 100, P.y - 6 - Math.tan(pitch) * 100, P.z - Math.cos(a) * 100); fov = 64 * clamp(zoom, 0.4, 1.2); ease = 1; }
        else { const under = s.route.lifts.some(L => L.high && Sim.within(L.high.roof, s.x, s.z)), a = s.psi + (under ? 3.08 : 2.2) - yaw, D = 22 * zoom * tall; P.set(s.x + Math.sin(a) * D, 3 + pitch * 10 + heave, s.z - Math.cos(a) * D); look.set(s.x, 3 + heave, s.z); ease = 1; }
        if (cam !== 1) for (const L of s.route.lifts) if (L.high) for (let k = 1; k <= 16; k++) { const t = k / 16; if (Sim.within(L.high.roof, s.x + (P.x - s.x) * t, s.z + (P.z - s.z) * t)) P.y = Math.min(P.y, (L.high.under - 0.45 - 2.2 * (1 - t)) / t); }      // look in under the low bridge after her
      }
      else if (cam === 0) {
        chaseYaw += Math.atan2(Math.sin(s.psi - chaseYaw), Math.cos(s.psi - chaseYaw)) * (1 - Math.exp(-turn * 1.4));
        const a = chaseYaw - yaw, D = 285 * size() * zoom * tall * (s.route.horns ? 0.62 : 1), c = Math.cos(pitch);      // closer in thick fog, or she would be out of sight herself
        P.set(s.x - Math.sin(a) * c * D, Math.sin(pitch) * D + 18, s.z + Math.cos(a) * c * D); look.set(s.x + Math.sin(a) * 35, 14, s.z - Math.cos(a) * 35);
      } else if (cam === 1) {
        ship.updateMatrixWorld(); const side = clamp(-Math.sin(yaw) * 1.6, -1, 1); const eye = big().eye || [14.6, 38.6, 45.8]; ship.localToWorld(P.set(side * eye[0], eye[1], eye[2])); const a = s.psi - yaw; look.set(P.x + Math.sin(a) * 100, P.y - 9 - Math.tan(pitch) * 100, P.z - Math.cos(a) * 100); fov = 62 * clamp(zoom, 0.4, 1.2); ease = 1;
      } else if (cam === 2) { const D = (boat() ? 170 : 560 * size()) * zoom * tall; P.set(s.x, D, s.z + D * 0.12); look.set(s.x, 0, s.z - 10); }
      else if (free()) { const a = s.psi + 2.1 - yaw, D = 250 * size() * zoom * tall; P.set(s.x + Math.sin(a) * D, 24 + pitch * 90, s.z - Math.cos(a) * D); look.set(s.x, 14, s.z); ease = 1; }
      else { const q = S.atBerth(s.route, s.route.berth.side * 178 * size() + Math.sin(yaw) * 60, -s.route.berth.wall - 4); P.set(q[0], 34 + pitch * 40, q[1]); look.set(s.x, 10, s.z); fov = clamp(10500 * size() / Math.hypot(s.x - P.x, s.z - P.z), 14, 62) * zoom; }
      if (snap || lastCam !== view) { if (snap || cam || lastCam === 1) { camPos.copy(P); camLook.copy(look); } snap = false; lastCam = view; }
      // Follow the ship rigidly and ease only the change of angle, so the camera never lags behind.
      camPos.lerp(P, ease); camLook.lerp(look, cam === 1 && mode === 'play' ? 1 : ease);
      camera.position.copy(camPos); camera.position.y = Math.max(camera.position.y, (boat() ? 2.5 : 4) + Math.max(0, world.wave(camera.position.x, camera.position.z, clock)));
      shake *= Math.exp(-dt * 3); camera.position.y += Math.sin(wall * 47) * shake * 2.5; camera.position.x += Math.cos(wall * 39) * shake * 2;
      // Lift the picture clear of the console, so that the vessel sits in the middle of what is left to see.
      const hudH = mode === 'play' ? $('console').offsetHeight + (document.body.classList.contains('corner') ? 0 : 6) : 0; const sx = -beside() / 2 / vw, lift = mode !== 'play' ? 0 : cam === 1 ? hudH * 0.38 : Math.round(hudH / 2 + middle(fov) * vh), key = [fov, hudH, sx, wideness, mode, choosing, lift].join();
      if (camera.userData.h !== key) { camera.fov = fov; camera.userData.h = key; const w = vw, h = vh; camera.setViewOffset(w, h, w * sx + (w - wideness) / 2, mode === 'menu' && !sx ? h * (choosing ? 0.32 : 0.12) : lift, w, h); }
      camera.lookAt(camLook);
      /* Far away, thin things in front of a wall flicker when the picture begins very close to the eye. So it begins further out whenever nothing is near. */
      const C = camera.position, edge = Q => { let m = 1e9; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) { const [ax, az] = Q[j], ex = Q[i][0] - ax, ez = Q[i][1] - az, t = clamp(((C.x - ax) * ex + (C.z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1); m = Math.min(m, Math.hypot(C.x - ax - ex * t, C.z - az - ez * t)); } return m; };
      let room = cam === 1 && mode === 'play' ? 0 : Math.min(C.y - 1.5, (C.distanceTo(ship.position) - (boat() ? 15 : big().L / 2 + 5)) * 0.35); if (C.y > 160) room = 12;
      else if (room > 2) { for (const o of s.route.obstacles) { const q = o.poly[0]; if (Math.abs(q[0] - C.x) + Math.abs(q[1] - C.z) < 700) room = Math.min(room, edge(o.poly) * 0.35); } s.traffic.forEach((m, i) => { room = Math.min(room, edge(S.moverPoly(s, i)) * 0.35); }); if (s.route.dry) for (const r of [6, 13, 20, 28]) for (let k = 0; k < 8; k++) if (s.route.dry(C.x + r * Math.cos(k * 0.785), C.z + r * Math.sin(k * 0.785))) room = Math.min(room, r * 0.35); }
      const near = [12, 8, 5, 3].find(n => room >= n) || 2; if (near !== camera.near) { camera.near = near; camera.updateProjectionMatrix(); }
    }

    let quality = 2, slow = 0, vw = innerWidth, vh = innerHeight; const calm = matchMedia('(prefers-reduced-motion:reduce)');
    function resize(w, h) { vw = w; vh = h; view.style.width = w + 'px'; view.style.height = h + 'px'; view.style.top = innerHeight - h + 'px'; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, [1, 1.25, 2][quality])); renderer.setSize(w, h, false); camera.aspect = w / h; camera.userData.h = ''; camera.updateProjectionMatrix(); world.size(w, h); }
    new ResizeObserver(() => $('hud').style.setProperty('--deck', $('hud').clientHeight - $('console').offsetTop + 'px')).observe($('console'));      // the messages stand on top of the controls
    addEventListener('resize', () => { layout(); if (mode === 'play') { hud(); drawChart(); } });
    function adapt(dt) {                                       // drop detail when the frame rate stays low
      slow = clamp(slow + (dt > 0.029 ? 1 : -1.5), 0, 90);
      if (slow >= 90 && quality > 0) { quality--; slow = 0; world.mirrorOn = quality > 0; }
    }

    /** In thick fog the other ships sound their horns: louder when they are near, and from the side where they are. */
    let hoot = 4, turnOf = 0;
    function foghorns(dt) {
      if ((hoot -= dt) > 0) return; const i = turnOf++ % s.traffic.length, m = s.traffic[i], dx = m.x - s.x, dz = m.z - s.z, D = Math.hypot(dx, dz); hoot = 7; if (D > 1800) return;
      Sound.horn(i ? 1 : 2, i ? 215 : 128, clamp(1.15 - D / 1500, 0.12, 0.95), clamp((dx * Math.cos(s.psi) + dz * Math.sin(s.psi)) / D, -0.9, 0.9));
    }
    let acc = 0;
    /** Move everything on by `real` seconds of the player's time. The hand on the wheel keeps real time; the ship and the sea go faster or slower. */
    function advance(real) {
      const dt = mode === 'play' ? real * speed : real; clock += dt; wall += real; frame++;
      if (mode === 'play') {
        const port = keys.KeyA || keys.ArrowLeft, stbd = keys.KeyD || keys.ArrowRight;
        if (port !== stbd && (port || stbd)) s.rudderOrder = clamp((boat() && s.rudderOrder * (stbd ? 1 : -1) < 0 ? 0 : s.rudderOrder) + (stbd ? 1 : -1) * (boat() ? 2 : 0.75) * real, -0.611, 0.611);
        else if (boat() && document.activeElement !== $('helm')) s.rudderOrder -= clamp(s.rudderOrder, -2.6 * real, 2.6 * real);      // her helm springs back
        s.bow = clamp((keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0) + holds.bow, -1, 1); s.tug = S.hasTug(s) || boat() ? clamp((keys.KeyC ? 1 : 0) - (keys.KeyX ? 1 : 0) + holds.tug, -1, 1) : 0;
        const h = Math.min(1, speed) / 60; acc += dt; while (acc >= h) { S.step(s, h); acc -= h; }      // smaller steps in slow motion, so it stays smooth
        if (frame % 6 === 0) path = S.predict(s);
        if (s.route.horns) foghorns(dt);
        events(); if (mode === 'play') Sound.update(s);
      } else if (mode === 'menu') s.t += dt;
      place(dt);
    }
    let last = performance.now(), pictures = 0;
    function loop(now) {
      requestAnimationFrame(loop); if (pictures < 4 && ++pictures === 4) reveal();      // by now the first pictures are on the screen
      if (window.__manual) return;
      const raw = (now - last) / 1000; last = now; const dt = Math.min(raw, 0.1); if (raw < 0.5) adapt(raw);
      if (!paused) advance(dt); render(dt);
    }
    function render(dt) {
      moveCamera(dt); world.update(clock, dt, ship.position);
      if (mode === 'play' && frame % 6 === 0) { hud(); drawChart(); }
      renderer.shadowMap.needsUpdate = true; world.follow(camera); world.reflect(camera); renderer.render(scene, camera);
    }

    menu(); layout(); requestAnimationFrame(loop);
    // A new version of the page puts a passage in progress back where it was.
    const hot = window.claude?.hot;
    hot?.snapshot?.(() => mode === 'play' ? { i: s.levelIndex, s: JSON.parse(JSON.stringify({ ...s, level: undefined, route: undefined, traffic: s.traffic.map(({ mesh, ...m }) => m), events: [] })) } : {});
    const back = d => { if (d && d.s) { start(d.i, d.s, d.s.trip); pause(true); } }; if (hot?.ready) hot.ready(back); else if (hot?.data) back(hot.data);
    window.game = { get s() { return s; }, start, planTrip, menu, advance, render, hud, drawChart, info: () => ({ mode, quality, ...renderer.info.render }), setCam(n) { setView(n); snap = true; }, setSpeed, snap() { snap = true; } };
  }
}
