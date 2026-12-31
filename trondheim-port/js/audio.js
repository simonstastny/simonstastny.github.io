/* Trondheim port: all sound is synthesised; nothing to download. */
(function () {
  'use strict';
  let ctx, master, eng, engGain, sea, thr, muted = false;
  function noise(sec) { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.97 + (Math.random() * 2 - 1) * 0.2; d[i] = l; } const s = ctx.createBufferSource(); s.buffer = b; return s; }
  function layer(freq, q) { const n = noise(4), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; n.connect(f).connect(g).connect(master); n.start(); return g; }
  window.Sound = {
    start() {
      if (ctx) { ctx.resume(); return; }
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ctx.destination);
        engGain = ctx.createGain(); engGain.gain.value = 0; const lp = ctx.createBiquadFilter(); lp.frequency.value = 170; engGain.connect(lp).connect(master);
        eng = [1, 1.51, 2.02].map(m => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.connect(engGain); o.start(); o.m = m; return o; });
        sea = layer(420, 0.4); thr = layer(140, 1.2);
      } catch (e) { ctx = null; }
    },
    update(s) {
      if (!ctx) return; const t = ctx.currentTime, r = Math.abs(s.rpm);
      eng.forEach(o => o.frequency.setTargetAtTime((s.route.boat ? 38 + r * 52 : 26 + r * 26) * o.m, t, 0.4)); engGain.gain.setTargetAtTime(0.05 + r * 0.13, t, 0.4);
      sea.gain.setTargetAtTime(0.10 + Math.min(1, Math.abs(s.u) / 6) * 0.3 + s.wind.speed * 0.012, t, 0.5); thr.gain.setTargetAtTime(Math.max(Math.abs(s.bow), Math.abs(s.tug)) * 0.7, t, 0.25);
    },
    quiet() { if (ctx) for (const g of [engGain, sea, thr]) g.gain.setTargetAtTime(0, ctx.currentTime, 0.3); },
    /** `loud` 0 to 1 and `side` -1 (port) to 1 (starboard) are for the horns of other ships, heard from afar. */
    horn(sec = 1.8, base = 78, loud = 1, side = 0) {
      if (!ctx) return; const t = ctx.currentTime, g = ctx.createGain(), f = ctx.createBiquadFilter(); f.frequency.value = loud < 1 ? 260 + 260 * loud : 520; g.connect(f); if (side && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = side; f.connect(p).connect(master); } else f.connect(master);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.32 * loud, t + 0.12); g.gain.setValueAtTime(0.32 * loud, t + sec); g.gain.linearRampToValueAtTime(0, t + sec + 0.35);
      for (const k of [1, 1.005, 1.498]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = base * k; o.connect(g); o.start(t); o.stop(t + sec + 0.4); }
    },
    thud(force) {
      if (!ctx) return; const t = ctx.currentTime, a = Math.min(1, 0.15 + force * 0.6), o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(75, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.5); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7); o.connect(g).connect(master); o.start(t); o.stop(t + 0.75);
      const n = noise(1), f = ctx.createBiquadFilter(), h = ctx.createGain(); f.type = 'bandpass'; f.frequency.value = 330; f.Q.value = 3; h.gain.setValueAtTime(a * 1.6, t); h.gain.exponentialRampToValueAtTime(0.001, t + 0.9); n.connect(f).connect(h).connect(master); n.start(t);
    },
    /** A steel buoy struck by a hull: a dull blow, and the hollow float ringing after it. */
    clang(force) {
      this.thud(force * 0.7); if (!ctx) return; const t = ctx.currentTime, a = Math.min(0.3, 0.05 + force * 0.25);
      for (const [f, k, d] of [[186, 1, 1.5], [411, 0.6, 1.1], [697, 0.35, 0.7], [1130, 0.18, 0.4]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(a * k, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d); o.connect(g).connect(master); o.start(t); o.stop(t + d + 0.05); }
    },
    toggle() { muted = !muted; if (ctx) master.gain.value = muted ? 0 : 0.7; return muted; },
  };
})();
