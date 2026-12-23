// Proves every level can be won: a simple autopilot plays with the same controls a player has.
// Run: node test/autopilot.js
require('../js/hamburg.js'); require('../js/trondheim.js'); require('../js/coast.js'); require('../js/sim.js');
const S = globalThis.Sim, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function pilot(s) {
  const R = s.route, T = R.track, haven = R.port === 'haven', B = R.berth, dk = S.docking(s), gone = S.trackPos(T, s.x, s.z), total = S.trackPos(T, ...T[T.length - 1]), side = haven ? 1 : Math.sin(Math.atan2(T[T.length - 1][0] - T[T.length - 2][0], -(T[T.length - 1][1] - T[T.length - 2][1])) - B.dir) < 0 ? 1 : -1;
  const wants = B.dir - side * Math.PI / 2;                                   // heading alongside
  const toGo = side * dk.along;                                             // metres still to run ahead
  if (!s.berthing && (haven ? s.z < -120 && s.x < 60 : toGo < (B.tol < 30 ? 130 : 330) && dk.off < 220 && total - gone < 700)) s.berthing = true;
  if (!s.berthing) {
    // Aim at a point on the track a ship length and a bit ahead.
    const at = m => { let i = 0, L; while ((L = Math.hypot(T[i + 1][0] - T[i][0], T[i + 1][1] - T[i][1])) < m && i < T.length - 2) { m -= L; i++; } return [T[i][0] + (T[i + 1][0] - T[i][0]) * m / L, T[i][1] + (T[i + 1][1] - T[i][1]) * m / L]; };
    const p = at(gone + 170), a = at(gone + 5), b = at(gone + 260), bend = Math.abs(wrap(Math.atan2(b[0] - p[0], -(b[1] - p[1])) - Math.atan2(p[0] - a[0], -(p[1] - a[1]))));
    const f = haven ? [0, 0] : R.flow(s.x, s.z), k = s.level.current * 2.5 * 14;                   // crab into the stream
    const X = haven ? [0, 0] : [a[0] - s.x, a[1] - s.z];                           // off the track: steer back harder
    const err = wrap(Math.atan2(p[0] + X[0] - f[0] * k - s.x, -(p[1] + X[1] - f[1] * k - s.z)) - s.psi);
    s.rudderOrder = S.clamp(err * 1.8 - s.r * 45, -0.61, 0.61);
    s.order = haven ? s.z > 500 ? 3 : 2 : total - gone < 900 ? 1 : gone < 500 || bend < 0.2 && total - gone > 1500 ? 3 : 2;
    const help = haven ? s.z < 150 : s.phase > 0 && Math.abs(s.u) < 3;
    s.bow = help ? Math.sign(err) * (Math.abs(err) > 0.1 ? 1 : 0) : 0; s.tug = help ? -s.bow : 0;
  } else {
    const eh = wrap(wants - s.psi);
    s.rudderOrder = 0;
    const wantU = S.clamp(toGo * 0.012, -0.6, 1.6);
    const fl = R.flow(s.x, s.z), e = wantU - s.u - (fl[0] * Math.sin(s.psi) - fl[1] * Math.cos(s.psi)) * s.level.current; s.order = Math.abs(toGo) < 15 && Math.abs(s.u) < 0.15 ? 0 : e > 0.25 ? 1 : e < -0.6 ? -2 : e < -0.15 ? -1 : 0;
    const gap = dk.off;
    const wantV = side * (Math.abs(toGo) < 70 ? S.clamp(gap * 0.02, 0.1, 0.6) : S.clamp((gap - 55) * 0.02, -0.5, 0.5)); // towards the quay
    const f = S.clamp((wantV - s.v) * 6, -1, 1), y = S.clamp(eh * 7 - s.r * 260, -1, 1);
    s.bow = S.clamp(f + y, -1, 1); s.tug = S.clamp(f - y, -1, 1);
    if (dk.inBox) s.order = 0;
  }
}

// The tug has to go round the ship, never through it, and never jump.
const OUTLINE = [[-5, 13.8], [5, 13.8], [5.2, -5], [2.5, -13], [0, -14.2], [-2.5, -13], [-5.2, -5]];
const cut = (A, B) => [A, B].every(P => P.every((a, i) => { const b = P[(i + 1) % P.length], nx = b[1] - a[1], nz = a[0] - b[0], q = X => X.map(p => p[0] * nx + p[1] * nz), u = q(A), v = q(B); return Math.max(...u) > Math.min(...v) + 0.01 && Math.max(...v) > Math.min(...u) + 0.01; }));
function watch(route) {
  const tug = { ...route.tugWait }, r = { tug, through: 0, aground: 0, top: 0, sides: new Set() };
  r.step = (s, dt) => {
    const x = tug.x, z = tug.z; S.moveTug(tug, s, dt); r.top = Math.max(r.top, Math.hypot(tug.x - x, tug.z - z) / dt); r.sides.add(tug.side);
    const c = Math.cos(tug.psi), n = Math.sin(tug.psi), P = OUTLINE.map(([a, b]) => [tug.x + a * c - b * n, tug.z + a * n + b * c]);
    if (cut(P, S.hullAt(s.x, s.z, s.psi))) { if (!r.through++) console.log('   tug in the ship at', s.t.toFixed(1), tug, s.x, s.z, s.psi); }
    if (route.obstacles.some(o => Math.abs(o.box[0] + o.box[2] - 2 * tug.x) < o.box[2] - o.box[0] + 40 && Math.abs(o.box[1] + o.box[3] - 2 * tug.z) < o.box[3] - o.box[1] + 40 && cut(P, o.poly))) r.aground++;
  };
  r.report = name => { console.log(`   tug, ${name}: ${r.through} frames in the ship, ${r.aground} aground, top speed ${r.top.toFixed(0)}, sides ${[...r.sides]}`); if (r.through || r.top > 60) bad++; };
  return r;
}
let bad = 0;
S.LEVELS.forEach((L, i) => {
  if (S.ROUTES[L.route].boat) return;                                       // a trip without a goal: see test/tug.js
  if (process.argv[3] && +process.argv[3] !== i) return;
  const s = S.create(i), w = watch(s.route);
  while (s.status === 'sailing' && s.t < 1100) {
    pilot(s); S.step(s, 1 / 60); w.step(s, 1 / 60);
    if (process.argv[2] && Math.floor(s.t * 60) % 600 === 0) console.log(s.t.toFixed(0), s.x.toFixed(0), s.z.toFixed(0), (s.psi * 57.3).toFixed(0), 'phase', s.phase, 'off', S.docking(s).off.toFixed(0), 'along', S.docking(s).along.toFixed(0), S.speedKn(s).toFixed(1), s.order, s.hull.toFixed(0));
    for (const e of s.events.splice(0)) if (/hit|buoy|speed/.test(e.type) || process.argv[2]) console.log('  ', s.t.toFixed(0) + 's', JSON.stringify(e));
  }
  console.log(L.name, s.status, s.t.toFixed(0) + 's', 'hull', s.hull.toFixed(0), s.reason, JSON.stringify(s.result || ''));
  w.report('passage'); if (s.status !== 'won') bad++;
});
// Ploughing straight on must end in a loss, not a crash or a NaN.
const s = S.create(0); s.order = 4; while (s.status === 'sailing' && s.t < 600) S.step(s, 1 / 60);
console.log('No hands on the wheel:', s.status, s.reason, 'x', s.x.toFixed(0), 'z', s.z.toFixed(0));
if (s.status !== 'lost' || !isFinite(s.x)) bad++;
// Awkward handling: turning on the spot both ways, berthing with the bow east, and random orders.
for (const [name, x, z, psi, u, act] of [
  ['spin right', 180, 100, 0, 0, s => { s.bow = 1; s.tug = -1; }], ['spin left', 180, 100, 0, 0, s => { s.bow = -1; s.tug = 1; }],
  ['berth facing east', -140, -170, 1.4, 0, s => { s.bow = -0.6; s.tug = s.t % 20 < 10 ? -1 : 1; }], ['entering hard left', -70, 650, 0, 3, s => { s.order = 2; }], ['entering hard right', 90, 650, 0, 5, s => { s.order = 4; }],
  ...Array.from({ length: 12 }, (_, i) => ['random ' + i, 150, 250, i, 1, s => { if (Math.floor(s.t * 60) % 300 === 0) { const q = n => Math.sin(s.t * 7.3 + i * 5.1 + n) ; s.order = Math.round(q(0) * 3); s.rudderOrder = q(1) * 0.6; s.bow = Math.round(q(2)); s.tug = Math.round(q(3)); } }]),
]) { const s = S.create(1), w = watch(s.route); Object.assign(s, { x, z, psi, u, phase: 1 }); if (z < 600) Object.assign(w.tug, { x: x - 39 * Math.cos(psi) - 76 * Math.sin(psi), z: z - 39 * Math.sin(psi) + 76 * Math.cos(psi) }); for (let i = 0; i < 60 * 120 && s.status === 'sailing'; i++) { act(s); S.step(s, 1 / 60); w.step(s, 1 / 60); } w.report(name); }
process.exit(bad ? 1 : 0);
