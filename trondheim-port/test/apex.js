/* Celebrity Apex under your own hands: speed, stopping, turning circle, thrusters, and leaving every place she can start from. Run: node test/apex.js */
for (const f of ['trondheim', 'coast', 'sim']) require(__dirname + '/../js/' + f + '.js');
const S = Sim, I = S.LEVELS.findIndex(l => l.route === 'tug'), dt = 1 / 60, ship = 2.5; let bad = 0; const ok = (t, name) => { if (!t) bad++; console.log(t ? 'ok  ' : 'FAIL', name); };
const at = (place, more) => { const s = Object.assign(S.create(I, { boat: 'apex', time: 'midday', weather: 'clear', place, seed: 0.4 }), more); s.traffic = []; return s; }, open = more => at('fjord', { x: -1500, z: -3300, psi: 1.57, ...more });
const until = (s, f, max = 400) => { let t = 0; while (!f(s) && t < max) { S.step(s, dt); t += dt; } return t * ship; };      // in seconds on board

let s = open({ order: 4, u: 9, rpm: 1, x: -2700 }), p; until(s, () => 0, 130); const top = S.speedKn(s); ok(top > 20 && top < 24, `full ahead: ${top.toFixed(1)} knots`);
s = open({ x: -2700, u: 10, rpm: 1, order: -3 }); p = [s.x, s.z]; let t = until(s, s => s.u <= 0), d = Math.hypot(s.x - p[0], s.z - p[1]); ok(d > 400 && d < 2200, `full astern from ${(10 * S.KN).toFixed(0)} knots: stops in ${d.toFixed(0)} m and ${(t / 60).toFixed(1)} minutes`);
s = open({ u: 8, rpm: 0.7, order: 3, rudderOrder: 0.611, psi: 0, x: -2000, z: -2600 }); let lo = 1e9, hi = -1e9; t = until(s, s => { lo = Math.min(lo, s.x); hi = Math.max(hi, s.x); return s.psi > 2 * Math.PI; }); d = (hi - lo) / S.APEX.L; ok(d > 1.8 && d < 5, `helm hard over: full circle ${d.toFixed(1)} lengths wide in ${(t / 60).toFixed(1)} minutes`);
s = open({ bow: 1, tug: -1, psi: 0 }); p = [s.x, s.z]; t = until(s, s => s.psi > 2 * Math.PI, 900); d = Math.hypot(s.x - p[0], s.z - p[1]); ok(t > 240 && t < 1500 && d < 250, `turns on the spot in ${(t / 60).toFixed(1)} minutes, drifting ${d.toFixed(0)} m`);
s = open({ bow: 1, tug: 1, psi: 0 }); until(s, () => 0, 40); ok(s.v * S.KN > 0.5 && s.v * S.KN < 2 && Math.abs(s.psi) < 0.25, `both thrusters: sideways at ${(s.v * S.KN).toFixed(1)} knots`);
for (const [id, name, , starts] of S.EXPLORE.places) {
  if (!starts?.apex) continue; const s = at(id); let hit = []; const go = n => { for (let i = 0; i < n * 60; i++) { S.step(s, dt); hit.push(...s.events.splice(0).filter(e => /hit|touch|aground/.test(e.type)).map(e => e.name || e.type)); } };
  /* first off the quay with the thrusters, then straight out: she is too long to turn away while she is still close */
  const x = s.x, z = s.z, q = s.psi, off = id === 'turistkai' ? -90 : 0; for (let i = 0; i < 170 * 4; i++) { const e = (s.x - x) * Math.cos(q) + (s.z - z) * Math.sin(q); if (!s.order && Math.abs(e - off) < 8) s.order = 2; s.rudderOrder = S.clamp((q - s.psi) * 2 - s.r * 30, -0.6, 0.6); const side = S.clamp((off - e) * 0.05 - s.v * 1.5, -0.8, 0.8), turn = (q - s.psi) * 20 - s.r * 400; s.bow = S.clamp(side + turn, -1, 1); s.tug = S.clamp(side - turn, -1, 1); go(0.25); }
  ok(!hit.length && Math.hypot(s.x - x, s.z - z) > 250, `${name}: lies free and sails straight out, ${Math.hypot(s.x - x, s.z - z).toFixed(0)} m, bumps: ${[...new Set(hit)].join(', ') || 'none'}`);
}
process.exit(bad ? 1 : 0);
