// Subtle sound, made live in the browser (no sound files, no music).
//   • engine: a soft low hum that rises with speed and a little in drifts
//   • tyres: a gentle hiss while sliding
//   • wind: airy noise that grows with speed
//   • birds: an occasional chirp in the distance
// Everything is quiet on purpose so it sits under your own music.
// Browsers only allow sound after a tap, so it starts on the first touch.

export function createAudio() {
  let ctx = null, master = null;
  let engine = null, tyres = null, wind = null;
  let muted = localStorage.getItem('chilldrift.muted') === '1';
  let birdLevel = 0.6;
  let nextBird = 4;

  function noiseBuffer(c) {
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02; // brown-ish: softer than white noise
      d[i] = last * 3.5 * 0.5 + w * 0.5 * 0.15;
    }
    return b;
  }

  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    // gentle compressor so nothing ever pokes out
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -24; comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);

    const noise = noiseBuffer(ctx);

    // engine: two detuned saws through a low-pass filter
    {
      const out = ctx.createGain(); out.gain.value = 0;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 0.7;
      const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
      const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.detune.value = 9;
      const sub = ctx.createOscillator(); sub.type = 'sine';
      const g2 = ctx.createGain(); g2.gain.value = 0.5;
      const gs = ctx.createGain(); gs.gain.value = 0.8;
      o1.connect(lp); o2.connect(g2).connect(lp); sub.connect(gs).connect(lp);
      lp.connect(out).connect(master);
      o1.start(); o2.start(); sub.start();
      engine = { out, lp, o1, o2, sub };
    }
    // tyres: band-passed noise
    {
      const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.9;
      const out = ctx.createGain(); out.gain.value = 0;
      src.connect(bp).connect(out).connect(master);
      src.start();
      tyres = { out, bp };
    }
    // wind: low-passed noise
    {
      const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true; src.playbackRate.value = 0.7;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
      const out = ctx.createGain(); out.gain.value = 0;
      src.connect(lp).connect(out).connect(master);
      src.start(0, 0.7);
      wind = { out, lp };
    }
  }

  function chirp() {
    const t = ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 4);
    const base = 2600 + Math.random() * 1600;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const g = ctx.createGain(); g.gain.value = 0.0;
    if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; g.connect(pan).connect(master); } else g.connect(master);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.connect(g);
    let at = t;
    for (let i = 0; i < notes; i++) {
      const f = base * (0.85 + Math.random() * 0.35);
      o.frequency.setValueAtTime(f, at);
      o.frequency.exponentialRampToValueAtTime(f * (1.15 + Math.random() * 0.3), at + 0.07);
      g.gain.setValueAtTime(0.0, at);
      g.gain.linearRampToValueAtTime(0.018 * birdLevel, at + 0.015);
      g.gain.linearRampToValueAtTime(0.0, at + 0.09);
      at += 0.11 + Math.random() * 0.08;
    }
    o.start(t); o.stop(at + 0.1);
  }

  function update(state, dt) {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const sp = Math.min(1, state.speed / 25);
    const drift = state.drift;
    // engine: ~ 40 Hz idle → ~ 95 Hz cruising, a bit higher when the tail is out
    const f = 38 + sp * 52 + drift * 14 + (state.gas || 0) * 10 + (state.spin || 0) * 12;
    engine.o1.frequency.setTargetAtTime(f, t, 0.15);
    engine.o2.frequency.setTargetAtTime(f * 2, t, 0.15);
    engine.sub.frequency.setTargetAtTime(f / 2, t, 0.15);
    engine.lp.frequency.setTargetAtTime(260 + sp * 260 + drift * 200, t, 0.2);
    engine.out.gain.setTargetAtTime(0.05 + sp * 0.06, t, 0.3);
    // tyres
    const slide = Math.max(0, drift - 0.15) / 0.85;
    tyres.out.gain.setTargetAtTime(slide * (0.4 + 0.6 * slide) * 0.2 * sp, t, 0.08);
    tyres.bp.frequency.setTargetAtTime(700 + slide * 500, t, 0.2);
    // wind
    wind.out.gain.setTargetAtTime(0.02 + sp * sp * 0.09, t, 0.5);
    wind.lp.frequency.setTargetAtTime(350 + sp * 600, t, 0.5);
    // birds
    nextBird -= dt;
    if (nextBird <= 0) { if (birdLevel > 0) chirp(); nextBird = 3 + Math.random() * 9 / Math.max(0.3, birdLevel); }
  }

  function setMuted(m) {
    muted = m;
    localStorage.setItem('chilldrift.muted', m ? '1' : '0');
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.55, ctx.currentTime, 0.1);
  }

  function pause(p) { if (ctx) (p ? ctx.suspend() : ctx.resume()); }

  return {
    start, update, pause, setMuted,
    get muted() { return muted; },
    get running() { return ctx ? ctx.state : "not started"; },
    set birds(v) { birdLevel = v; },
  };
}
