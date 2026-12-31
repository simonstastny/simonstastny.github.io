/* Leaving port and the last boat from Munkholmen: both can be won by careful sailing, and both can be lost by careless sailing. Run: node test/missions.js [-v] */
for (const f of ['trondheim', 'coast', 'sim']) require(__dirname + '/../js/' + f + '.js');
const S = Sim, dt = 1 / 60, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = S.clamp, talk = process.argv.includes('-v'); let bad = 0; const ok = (t, name) => { if (!t) bad++; console.log(t ? 'ok  ' : 'FAIL', name); };
const level = route => S.LEVELS.findIndex(l => l.route === route);
function sail(route, act, max = 1200) {
  const s = S.create(level(route)), log = []; let n = 0;
  while (s.status === 'sailing' && s.t < max) { act(s); S.step(s, dt); for (const e of s.events.splice(0)) { if (!/won|lost|phase|lift|touch/.test(e.type)) log.push(e.type + (e.name ? ' ' + e.name : '')); if (talk) console.log('  ', s.t.toFixed(0), JSON.stringify(e)); }
    if (talk && n++ % 600 === 0) console.log(s.t.toFixed(0), 'x', s.x.toFixed(0), 'z', s.z.toFixed(0), 'psi', (s.psi * 57.3).toFixed(0), 'kn', S.speedKn(s).toFixed(1), 'phase', s.phase, 'hull', s.hull.toFixed(0), 'off', S.docking(s).off.toFixed(1), 'along', S.docking(s).along.toFixed(1)); }
  s.log = log; return s;
}
const sum = s => `${s.status} after ${s.t.toFixed(0)} s, hull or comfort ${s.hull.toFixed(0)}, ${JSON.stringify(s.result || s.reason)} ${[...new Set(s.log)].join(', ')}`;
/** The point on the track `m` metres further on than she is. */
const ahead = (s, m) => { const T = s.route.track; let run = S.trackPos(T, s.x, s.z) + m; for (let i = 1; i < T.length; i++) { const L = Math.hypot(T[i][0] - T[i - 1][0], T[i][1] - T[i - 1][1]); if (run < L || i === T.length - 1) { const q = Math.min(1.5, run / L); return [T[i - 1][0] + (T[i][0] - T[i - 1][0]) * q, T[i - 1][1] + (T[i][1] - T[i - 1][1]) * q]; } run -= L; } };
const aim = (s, m) => { const p = ahead(s, m); return wrap(Math.atan2(p[0] - s.x, s.z - p[1]) - s.psi); };

/* off the pier sideways, then turn, then go */
let s = sail('leave', s => {
  const d = S.docking(s), push = (side, turn) => { s.bow = clamp(side + turn, -1, 1); s.tug = clamp(side - turn, -1, 1); };
  if (!s.phase) { s.order = 0; const e = wrap(0.749 - s.psi); push(-1, e * 20 - s.r * 400); return; }
  const e = aim(s, 380); s.rudderOrder = clamp(e * 2 - s.r * 60, -0.6, 0.6); push(0, Math.abs(s.u) < 3 ? e * 4 - s.r * 300 : 0);
  s.order = Math.abs(e) > 0.6 ? (s.u > 0.8 ? 0 : 1) : s.phase === 2 ? 4 : S.speedKn(s) > 8.5 ? 2 : 3;
}); ok(s.status === 'won' && s.hull > 95 && !s.log.length, 'leaving port: ' + sum(s));
s = sail('leave', s => { s.order = 4; }, 400); ok(s.status !== 'won' && s.hull < 90, 'full ahead without pushing off: ' + sum(s));
s = sail('leave', s => { s.order = 0; }, 120); ok(s.status === 'sailing' && s.hull > 97 && s.maxTouch < 0.28, 'doing nothing, the wind only leans her on the pier: ' + sum(s));

/* home with the waves behind her */
const home = s => {
  const d = S.docking(s), B = s.route.berth;
  if (s.phase === 3 && s.z > 292) { const e = wrap(B.dir + Math.PI / 2 - s.psi), go = -d.along * d.side * -1, toGo = Math.sin(s.psi - B.dir) > 0 ? d.along : -d.along; s.rudderOrder = 0;
    const run = (B.x - s.x) * Math.sin(s.psi) - (B.z - s.z) * Math.cos(s.psi), want = clamp(run * 0.12, -0.8, 1.4); s.order = d.inBox && Math.abs(s.u) < 0.5 ? 0 : s.u < want - 0.2 ? 1 : s.u > want + 0.3 ? -1 : 0;
    const side = clamp((d.off > 0.8 ? 0.25 : 0.08) * d.side - s.v * 0.8, -0.5, 0.5), t = clamp(e * 3 - s.r * 6, -0.6, 0.6); s.bow = clamp(side + t, -1, 1); s.tug = clamp(side - t, -1, 1); return; }
  const e = aim(s, s.z > 0 ? 16 : 45); s.rudderOrder = clamp(e * 1.6 - s.r * 1.5, -0.61, 0.61); s.bow = s.tug = 0; if (s.u < 2.5) { s.bow = clamp(e * 2, -1, 1); s.tug = -s.bow; }
  s.order = s.z > 255 ? 1 : s.z > 0 ? (s.u > 2.4 ? 1 : 2) : 4;
};
s = sail('lastboat', home, 700); ok(s.status === 'won' && s.hull > 75, 'last boat: ' + sum(s));
s = sail('lastboat', s => { const e = wrap(1.57 - s.psi); s.rudderOrder = clamp(e * 2, -0.6, 0.6); s.order = 2; }, 200); ok(s.status === 'lost' || s.hull < 50, 'side on to the waves: ' + sum(s));
process.exit(bad ? 1 : 0);
