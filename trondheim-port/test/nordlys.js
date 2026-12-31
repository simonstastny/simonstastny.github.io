/* MS Nordlys under your own hands: speed, stopping, turning circle, thrusters, and leaving Pir I. Run: node test/nordlys.js */
for (const f of ['trondheim', 'coast', 'sim']) require(__dirname + '/../js/' + f + '.js');
const S = Sim, I = S.LEVELS.findIndex(l => l.route === 'tug'), dt = 1 / 60, ship = 2.5; let bad = 0; const ok = (t, name) => { if (!t) bad++; console.log(t ? 'ok  ' : 'FAIL', name); };
const at = (place, more) => { const s = Object.assign(S.create(I, { boat: 'nordlys', time: 'midday', weather: 'clear', place, seed: 0.4 }), more); s.traffic = []; return s; }, open = more => at('fjord', { x: -1500, z: -3300, psi: 1.57, ...more });
const until = (s, f, max = 400) => { let t = 0; while (!f(s) && t < max) { S.step(s, dt); t += dt; } return t * ship; };      // in seconds on board

let s = open({ order: 4, psi: 0 }); s.z = -1500; s.x = -2700; s.psi = 0.2; until(s, () => 0, 150); const top = S.speedKn(s); ok(top > 16 && top < 19, `full ahead: ${top.toFixed(1)} knots`);
s = open({ x: -2900, u: 8.5, rpm: 1, order: -3 }); let p = [s.x, s.z], t = until(s, s => s.u <= 0); let d = Math.hypot(s.x - p[0], s.z - p[1]); ok(d > 250 && d < 900, `full astern from ${(8.5 * S.KN).toFixed(0)} knots: stops in ${d.toFixed(0)} m and ${(t / 60).toFixed(1)} minutes`);
s = open({ u: 8, rpm: 1, order: 4, rudderOrder: 0.611, psi: 0 }); let lo = 1e9, hi = -1e9; t = until(s, s => { lo = Math.min(lo, s.x); hi = Math.max(hi, s.x); return s.psi > 2 * Math.PI; }); d = (hi - lo) / S.NORDLYS.L; ok(d > 2.5 && d < 5, `helm hard over: full circle ${d.toFixed(1)} lengths wide in ${(t / 60).toFixed(1)} minutes`);
s = open({ bow: 1, tug: -1, psi: 0 }); p = [s.x, s.z]; t = until(s, s => s.psi > 2 * Math.PI); d = Math.hypot(s.x - p[0], s.z - p[1]); ok(t > 150 && t < 420 && d < 90, `turns on the spot in ${(t / 60).toFixed(1)} minutes, drifting ${d.toFixed(0)} m`);
s = open({ bow: 1, tug: 1, psi: 0 }); until(s, () => 0, 25); ok(s.v * S.KN > 0.6 && s.v * S.KN < 2 && Math.abs(s.psi) < 0.25, `both thrusters: sideways at ${(s.v * S.KN).toFixed(1)} knots`);
s = at('pir1'); let hit = 0; const go = n => { for (let i = 0; i < n * 60; i++) { S.step(s, dt); hit += s.events.splice(0).filter(e => /hit|aground/.test(e.type)).length; } }; ok(!s.route.obstacles.some(o => o.name === 'the coastal express'), 'her place at the quay is empty when she is the one you sail');
s.bow = s.tug = 1; go(14); s.bow = s.tug = 0; s.order = 2; const ps = s.psi; for (let i = 0; i < 130; i++) { s.rudderOrder = S.clamp((0.25 - s.psi) * 2 - s.r * 30, -0.6, 0.6); go(1); } ok(!hit && s.z < -1300, `off the quay and out of the basin: ${hit} bumps, ${Math.round(-687 - s.z)} m on her way after ${Math.round(s.t)} s of play`);
process.exit(bad ? 1 : 0);
