// Buoys that are run into, and the old jetty at Munkholmen. Run: node test/buoys.js
for (const f of ['trondheim', 'coast', 'sim']) require(__dirname + '/../js/' + f + '.js');
const S = globalThis.Sim, dt = 1 / 60, KN = S.KN; let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const trip = boat => S.create(S.LEVELS.findIndex(l => l.route === 'tug'), { boat, time: 'midday', weather: 'clear', place: 'fjord', seed: 0.4 });
const B = 2, SHOW = process.argv.includes('-v');      // the green buoy out on the fjord, with room all round
for (const [boat, v, order] of [['tug', 12, 4], ['tug', 4, 2], ['boat', 5, 4], ['tanker', 5, 4], ['nordlys', 7, 4], ['apex', 5, 4]]) for (const side of [0, 0.3, 0.9]) {
  const s = trip(boat), hull = s.route.boat || S.shipOf(s), [bx, bz] = s.route.buoys[B], psi = -Math.PI / 2, run = hull.L / 2 + 30; s.route.shoals = s.route.boat ? s.route.shoals : [];
  Object.assign(s, { x: bx + run, z: bz + side * hull.B / 2, psi, u: v, order, rpm: order / 4 }); let jolt = 0, blow = 0, far = 0, lean = 0, last = [bx, bz], jump = 0, under = 0, news = 0, t = 0, deep = 0;
  const step = () => { const q = s.buoys[B]; S.step(s, dt); t += dt; const H = S.hullAt(s.x, s.z, s.psi, hull.hull); for (const e of s.events.splice(0)) if (e.type === 'buoy') { news++; jolt = Math.max(jolt, e.jolt); blow = Math.max(blow, e.force); }
    far = Math.max(far, Math.hypot(q.x - bx, q.z - bz)); lean = Math.max(lean, Math.hypot(q.hx, q.hz)); jump = Math.max(jump, Math.hypot(q.x - last[0], q.z - last[1])); last = [q.x, q.z]; if (q.under) under += dt; else if (S.within(H, q.x, q.z) > 0) deep++; };
  while (s.x > bx - run - 40 && t < 90) step(); const passed = t < 90, tp = t; Object.assign(s, { x: bx - 900, u: 0, order: 0, rpm: 0 }); for (let i = 0; i < 60 * 60; i++) step(); const q = s.buoys[B], home = Math.hypot(q.x - bx, q.z - bz);
  check(passed && news >= 1 && news < 6 && home < 1.5 && !deep && jump < 1.2 && [q.x, q.z, q.hx, q.hz, s.u].every(Number.isFinite), `${boat} at ${(v * KN).toFixed(0)} kn, ${side} of her half width off: blow ${blow.toFixed(1)} m/s, ship loses ${jolt.toFixed(2)} m/s, buoy ${far.toFixed(0)} m off, leans ${(lean * 57.3).toFixed(0)} degrees, ${under.toFixed(1)} s under, ${news} knock(s), past in ${tp.toFixed(0)} s, ${home.toFixed(1)} m from home a minute later${jump >= 1.2 ? ', JUMP ' + jump.toFixed(1) : ''}${deep ? ', INSIDE ' + deep : ''}`);
}
/* the jetty, the pontoon and the swimming raft stop her from every side */
for (const [name, x, z] of [['the old jetty', -596.5, -1482], ['the pier at Munkholmen', -481, -1573], ['the swimming raft', -489, -1607]]) for (const boat of ['tug', 'boat']) {
  let worst = 0, hits = 0, tried = 0; for (let a = 0; a < 8; a++) { const s = trip(boat), psi = a * Math.PI / 4, o = s.route.obstacles.filter(o => o.name === name), X = x - Math.sin(psi) * 45, Z = z + Math.cos(psi) * 45; if (s.route.obstacles.some(q => S.within(q.poly, X, Z) > 0)) continue; tried++;
    Object.assign(s, { x: X, z: Z, psi, u: 4, order: 4 }); for (let i = 0; i < 60 * 15; i++) { S.step(s, dt); for (const e of s.events.splice(0)) if (e.name === name) hits++; worst = Math.max(worst, ...o.map(q => S.within(q.poly, s.x, s.z))); } }
  check(hits >= tried - 2 && hits > 0 && worst <= 0.01, `${name} stops the ${boat}: ${hits} knocks from ${tried} sides, her middle ${worst.toFixed(1)} m into it`);
}
process.exit(bad ? 1 : 0);
