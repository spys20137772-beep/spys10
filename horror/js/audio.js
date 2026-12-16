// All sounds are synthesized once at startup with OfflineAudioContext, then played
// through HRTF panners for 3D positioning. Files in assets/audio/<name>.mp3 override them.
import * as THREE from 'three';

const SR = 44100;
function noiseBuf(ctx, sec, ch = 1, brown = false) {
  const b = ctx.createBuffer(ch, Math.floor(sec * ctx.sampleRate), ctx.sampleRate);
  for (let c = 0; c < ch; c++) {
    const d = b.getChannelData(c); let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
  }
  return b;
}
async function render(sec, build, ch = 1) {
  const ctx = new OfflineAudioContext(ch, Math.ceil(sec * SR), SR);
  build(ctx, ctx.destination);
  return ctx.startRendering();
}
function env(ctx, g, t, a, peak, d, sus = 0) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus || 0.0001), t + a + d);
}
function noiseSrc(ctx, sec, brown) { const s = ctx.createBufferSource(); s.buffer = noiseBuf(ctx, sec, 1, brown); return s; }
function bp(ctx, f, q) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; return b; }
function lp(ctx, f, q = 0.7) { const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q; return b; }
function hp(ctx, f) { const b = ctx.createBiquadFilter(); b.type = 'highpass'; b.frequency.value = f; return b; }
const R = (a, b) => a + Math.random() * (b - a);

const SYN = {
  step: (heavy) => render(0.5, (c, out) => {
    const n = noiseSrc(c, 0.5), f = bp(c, R(500, 900) * (heavy ? 0.8 : 1), 1.1), g = c.createGain();
    n.connect(f).connect(g).connect(out); env(c, g, 0, 0.003, heavy ? 0.9 : 0.6, 0.09);
    const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(110, 0); o.frequency.exponentialRampToValueAtTime(45, 0.08);
    o.connect(og).connect(out); env(c, og, 0, 0.002, heavy ? 0.7 : 0.4, 0.1);
    if (Math.random() < 0.55) { // wood floor creak under the step
      const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.setValueAtTime(R(90, 150), 0.03); s.frequency.linearRampToValueAtTime(R(70, 190), 0.3);
      const sf = bp(c, R(700, 1300), 9), sg = c.createGain(); s.connect(sf).connect(sg).connect(out); env(c, sg, 0.03, 0.05, R(0.08, 0.2), 0.25);
      s.start(0); s.stop(0.5);
    }
    n.start(0); o.start(0); o.stop(0.5);
  }),
  mstep: (drag) => render(drag ? 0.9 : 0.5, (c, out) => {
    const n = noiseSrc(c, 0.9), f = bp(c, R(250, 420), 1.3), g = c.createGain();
    n.connect(f).connect(g).connect(out); env(c, g, 0, 0.002, 1.0, 0.07);
    const w = noiseSrc(c, 0.9), wf = bp(c, 2400, 3), wg = c.createGain(); w.connect(wf).connect(wg).connect(out); env(c, wg, 0.005, 0.002, 0.2, 0.03); // wet slap
    const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(70, 0); o.frequency.exponentialRampToValueAtTime(38, 0.1);
    o.connect(og).connect(out); env(c, og, 0, 0.002, 0.9, 0.14);
    if (drag) { const d = noiseSrc(c, 0.9), df = lp(c, 900), dg = c.createGain(); d.connect(df).connect(dg).connect(out); dg.gain.setValueAtTime(0.0001, 0.1); dg.gain.exponentialRampToValueAtTime(0.25, 0.3); dg.gain.exponentialRampToValueAtTime(0.0001, 0.85); d.start(0); }
    n.start(0); w.start(0); o.start(0); o.stop(0.9);
  }),
  creak: () => render(1.8, (c, out) => {
    const s = c.createOscillator(); s.type = 'sawtooth';
    const base = R(55, 110); s.frequency.setValueAtTime(base, 0);
    for (let t = 0.1; t < 1.6; t += 0.08) s.frequency.linearRampToValueAtTime(base * R(0.8, 1.5), t);
    const f = bp(c, R(500, 1100), 14), f2 = bp(c, R(1500, 2600), 10), g = c.createGain();
    s.connect(f).connect(g); s.connect(f2).connect(g); g.connect(out);
    g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.5, 0.25); g.gain.linearRampToValueAtTime(0.35, 1.2); g.gain.exponentialRampToValueAtTime(0.0001, 1.75);
    s.start(0); s.stop(1.8);
  }),
  slam: () => render(3.0, (c, out) => {
    const n = noiseSrc(c, 3), f = lp(c, 900), g = c.createGain(); n.connect(f).connect(g).connect(out); env(c, g, 0, 0.002, 1, 0.5);
    const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(60, 0); o.frequency.exponentialRampToValueAtTime(28, 0.6); o.connect(og).connect(out); env(c, og, 0, 0.002, 1, 0.8);
    for (let k = 0; k < 9; k++) { // chain rattle
      const r = noiseSrc(c, 0.2), rf = bp(c, R(2500, 5000), 8), rg = c.createGain(); r.connect(rf).connect(rg).connect(out);
      const t = 0.05 + k * R(0.05, 0.12); env(c, rg, t, 0.002, R(0.2, 0.5), 0.06); r.start(t);
    }
    n.start(0); o.start(0); o.stop(3);
  }),
  sting: () => render(2.6, (c, out) => {
    const comp = c.createDynamicsCompressor(); comp.connect(out);
    for (const fr of [196, 207.6, 233, 277, 415, 466, 587, 622]) {
      const o = c.createOscillator(); o.type = Math.random() < 0.5 ? 'sawtooth' : 'square';
      o.frequency.setValueAtTime(fr * 1.06, 0); o.frequency.exponentialRampToValueAtTime(fr * 0.93, 2.2);
      const g = c.createGain(); o.connect(g).connect(comp); env(c, g, 0, 0.004, 0.18, 2.2);
      o.start(0); o.stop(2.6);
    }
    const n = noiseSrc(c, 2.6), f = hp(c, 1500), g = c.createGain(); n.connect(f).connect(g).connect(comp); env(c, g, 0, 0.002, 0.9, 1.1);
    const s = c.createOscillator(); s.frequency.value = 2100; const v = c.createOscillator(); v.frequency.value = 23; const vg = c.createGain(); vg.gain.value = 300; v.connect(vg).connect(s.frequency);
    const sg = c.createGain(); s.connect(sg).connect(comp); env(c, sg, 0, 0.01, 0.25, 1.6); s.start(0); v.start(0); s.stop(2.6); v.stop(2.6);
    const sub = c.createOscillator(); sub.frequency.setValueAtTime(48, 0); sub.frequency.exponentialRampToValueAtTime(30, 1.5); const sbg = c.createGain(); sub.connect(sbg).connect(comp); env(c, sbg, 0, 0.002, 1, 1.5); sub.start(0); sub.stop(2.6);
    n.start(0);
  }),
  scream: () => render(1.8, (c, out) => {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(420, 0); o.frequency.exponentialRampToValueAtTime(240, 1.6);
    const v = c.createOscillator(); v.frequency.value = 31; const vg = c.createGain(); vg.gain.value = 60; v.connect(vg).connect(o.frequency);
    const n = noiseSrc(c, 1.8);
    const mix = c.createGain(); o.connect(mix); n.connect(mix);
    const g = c.createGain(); g.connect(out);
    for (const [fq, q] of [[750, 6], [1250, 7], [2700, 8], [3600, 9]]) mix.connect(bp(c, fq, q)).connect(g);
    g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(1.4, 0.06); g.gain.linearRampToValueAtTime(1.0, 1.0); g.gain.exponentialRampToValueAtTime(0.0001, 1.75);
    o.start(0); v.start(0); n.start(0); o.stop(1.8); v.stop(1.8);
  }),
  mbreath: () => render(2.2, (c, out) => {
    const n = noiseSrc(c, 2.2), f = bp(c, 600, 1.4), f2 = bp(c, 1700, 4), g = c.createGain();
    const am = c.createOscillator(); am.frequency.value = 34; const amg = c.createGain(); amg.gain.value = 0.35; am.connect(amg).connect(g.gain);
    n.connect(f).connect(g); n.connect(f2).connect(g); g.connect(out);
    g.gain.setValueAtTime(0.0001, 0); g.gain.linearRampToValueAtTime(0.6, 0.7); g.gain.linearRampToValueAtTime(0.08, 1.0); g.gain.linearRampToValueAtTime(0.75, 1.3); g.gain.exponentialRampToValueAtTime(0.0001, 2.1);
    n.start(0); am.start(0); am.stop(2.2);
  }),
  pbreath: (inhale) => render(1.1, (c, out) => {
    const n = noiseSrc(c, 1.1), f = bp(c, inhale ? 1300 : 800, 0.8), g = c.createGain();
    n.connect(f).connect(g).connect(out);
    g.gain.setValueAtTime(0.0001, 0); g.gain.linearRampToValueAtTime(0.35, inhale ? 0.4 : 0.15); g.gain.exponentialRampToValueAtTime(0.0001, inhale ? 0.95 : 0.8);
    n.start(0);
  }),
  heart: () => render(0.6, (c, out) => {
    for (const [t, a] of [[0, 1], [0.26, 0.7]]) {
      const o = c.createOscillator(); o.frequency.setValueAtTime(62, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.12);
      const g = c.createGain(); o.connect(g).connect(out); env(c, g, t, 0.008, a, 0.16); o.start(t); o.stop(t + 0.3);
    }
  }),
  click: () => render(0.12, (c, out) => {
    const n = noiseSrc(c, 0.12), f = bp(c, 2800, 4), g = c.createGain(); n.connect(f).connect(g).connect(out); env(c, g, 0, 0.001, 0.6, 0.025);
    const n2 = noiseSrc(c, 0.12), f2 = bp(c, 1800, 5), g2 = c.createGain(); n2.connect(f2).connect(g2).connect(out); env(c, g2, 0.045, 0.001, 0.35, 0.02);
    n.start(0); n2.start(0);
  }),
  knock: () => render(1.2, (c, out) => {
    const n = R(2, 4) | 0;
    for (let k = 0; k < n; k++) {
      const t = k * R(0.18, 0.3);
      const s = noiseSrc(c, 0.3), f = bp(c, 190, 4), g = c.createGain(); s.connect(f).connect(g).connect(out); env(c, g, t, 0.002, 1.2, 0.12); s.start(t);
    }
  }),
  drip: () => render(0.5, (c, out) => {
    const o = c.createOscillator(); o.frequency.setValueAtTime(R(1200, 1800), 0); o.frequency.exponentialRampToValueAtTime(500, 0.06);
    const g = c.createGain(); o.connect(g).connect(out); env(c, g, 0, 0.002, 0.25, 0.08); o.start(0); o.stop(0.5);
  }),
  slide: () => render(1.2, (c, out) => {
    const n = noiseSrc(c, 1.2, true), f = lp(c, 500, 2), g = c.createGain(); n.connect(f).connect(g).connect(out);
    g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(1.0, 0.08); g.gain.linearRampToValueAtTime(0.7, 0.8); g.gain.exponentialRampToValueAtTime(0.0001, 1.1);
    for (let k = 0; k < 6; k++) { const r = noiseSrc(c, 0.1), rf = bp(c, R(900, 2000), 6), rg = c.createGain(); r.connect(rf).connect(rg).connect(out); const t = R(0.05, 0.9); env(c, rg, t, 0.002, 0.3, 0.04); r.start(t); }
    n.start(0);
  }),
  rattle: () => render(1.0, (c, out) => {
    for (let k = 0; k < 14; k++) { const r = noiseSrc(c, 0.1), rf = bp(c, R(1800, 4200), 10), rg = c.createGain(); r.connect(rf).connect(rg).connect(out); const t = R(0, 0.8); env(c, rg, t, 0.001, R(0.1, 0.35), 0.03); r.start(t); }
  }),
  whisper: () => render(2.0, (c, out) => {
    const n = noiseSrc(c, 2), g = c.createGain(), mix = c.createGain(); mix.connect(g); g.connect(out);
    for (const fq of [900, 1700, 2900]) n.connect(bp(c, fq, 9)).connect(mix);
    g.gain.setValueAtTime(0.0001, 0);
    let t = 0.05; while (t < 1.8) { const d = R(0.06, 0.2); g.gain.linearRampToValueAtTime(R(0.2, 0.6), t + 0.03); g.gain.linearRampToValueAtTime(0.02, t + d); t += d + R(0.02, 0.12); }
    g.gain.linearRampToValueAtTime(0.0001, 1.95);
    n.start(0);
  }),
  thud: () => render(1.6, (c, out) => {
    const n = noiseSrc(c, 1.6), f = lp(c, 220), g = c.createGain(); n.connect(f).connect(g).connect(out); env(c, g, 0, 0.004, 1.2, 0.6);
    n.start(0);
  }),
  pickup: () => render(0.3, (c, out) => {
    const n = noiseSrc(c, 0.3), f = bp(c, 1400, 3), g = c.createGain(); n.connect(f).connect(g).connect(out); env(c, g, 0, 0.002, 0.4, 0.05); n.start(0);
  }),
  crunch: () => render(2.2, (c, out) => {
    const ws = c.createWaveShaper(); const cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 6); } ws.curve = cv; ws.connect(out);
    const n = noiseSrc(c, 2.2), f = lp(c, 1400), g = c.createGain(); n.connect(f).connect(g).connect(ws); env(c, g, 0, 0.002, 0.9, 0.9);
    const o = c.createOscillator(); o.frequency.setValueAtTime(70, 0); o.frequency.exponentialRampToValueAtTime(25, 1.5); const og = c.createGain(); o.connect(og).connect(ws); env(c, og, 0, 0.002, 1, 1.6);
    n.start(0); o.start(0); o.stop(2.2);
  }),
  glass: () => render(0.6, (c, out) => {
    for (let k = 0; k < 10; k++) { const r = noiseSrc(c, 0.1), rf = bp(c, R(2500, 7000), 6), rg = c.createGain(); r.connect(rf).connect(rg).connect(out); const t = R(0, 0.18); env(c, rg, t, 0.001, R(0.25, 0.7), 0.03); r.start(t); }
    const n = noiseSrc(c, 0.3), f = bp(c, 1800, 1), g = c.createGain(); n.connect(f).connect(g).connect(out); env(c, g, 0, 0.002, 0.3, 0.08); n.start(0);
  }),
  can: () => render(1.4, (c, out) => {
    let t = 0;
    for (let k = 0; k < 7; k++) {
      for (const fq of [720, 1130, 1690, 2380]) { const o = c.createOscillator(); o.frequency.value = fq * R(0.97, 1.03); const g = c.createGain(); o.connect(g).connect(out); env(c, g, t, 0.001, 0.12 * (1 - k / 8), 0.12); o.start(t); o.stop(t + 0.2); }
      const n = noiseSrc(c, 0.1), f = bp(c, 3000, 2), g = c.createGain(); n.connect(f).connect(g).connect(out); env(c, g, t, 0.001, 0.4 * (1 - k / 8), 0.02); n.start(t);
      t += R(0.06, 0.2) * (1 + k * 0.15);
    }
  }),
  bottle: () => render(1.2, (c, out) => {
    const n = noiseSrc(c, 0.4), f = hp(c, 1200), g = c.createGain(); n.connect(f).connect(g).connect(out); env(c, g, 0, 0.001, 1.0, 0.12); n.start(0);
    for (let k = 0; k < 22; k++) { const r = noiseSrc(c, 0.1), rf = bp(c, R(3000, 9000), 8), rg = c.createGain(); r.connect(rf).connect(rg).connect(out); const t = R(0.02, 0.7); env(c, rg, t, 0.001, R(0.15, 0.45), 0.04); r.start(t); }
    for (const fq of [2200, 3400]) { const o = c.createOscillator(); o.frequency.value = fq; const og = c.createGain(); o.connect(og).connect(out); env(c, og, 0, 0.001, 0.15, 0.3); o.start(0); o.stop(0.5); }
  }),
  clank: () => render(0.6, (c, out) => {
    const n = noiseSrc(c, 0.3), f = bp(c, 600, 2), g = c.createGain(); n.connect(f).connect(g).connect(out); env(c, g, 0, 0.002, 0.9, 0.08); n.start(0);
    const n2 = noiseSrc(c, 0.3), f2 = bp(c, 600, 2), g2 = c.createGain(); n2.connect(f2).connect(g2).connect(out); env(c, g2, 0.14, 0.002, 0.4, 0.05); n2.start(0.14);
  }),
  locker: () => render(1.0, (c, out) => {
    const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.setValueAtTime(230, 0); s.frequency.linearRampToValueAtTime(170, 0.4);
    const sf = bp(c, 1900, 10), sg = c.createGain(); s.connect(sf).connect(sg).connect(out); sg.gain.setValueAtTime(0.0001, 0); sg.gain.exponentialRampToValueAtTime(0.15, 0.05); sg.gain.exponentialRampToValueAtTime(0.0001, 0.45); s.start(0); s.stop(0.5);
    for (const fq of [310, 520, 870]) { const o = c.createOscillator(); o.frequency.value = fq; const g = c.createGain(); o.connect(g).connect(out); env(c, g, 0.42, 0.002, 0.18, 0.35); o.start(0.42); o.stop(0.9); }
    const n = noiseSrc(c, 0.3), f = lp(c, 700), g = c.createGain(); n.connect(f).connect(g).connect(out); env(c, g, 0.42, 0.002, 0.8, 0.08); n.start(0.42);
  }),
  gasp: () => render(1.3, (c, out) => {
    const n = noiseSrc(c, 1.3), f = bp(c, 1100, 0.9), f2 = bp(c, 2600, 3), g = c.createGain(); n.connect(f).connect(g); n.connect(f2).connect(g); g.connect(out);
    g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.9, 0.05); g.gain.linearRampToValueAtTime(0.3, 0.35); g.gain.linearRampToValueAtTime(0.5, 0.55); g.gain.exponentialRampToValueAtTime(0.0001, 1.2);
    n.start(0);
  }),
  buzz: () => render(1.2, (c, out) => {
    for (const t0 of [0, 0.55]) {
      const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 165;
      const f = lp(c, 900), g = c.createGain(); o.connect(f).connect(g).connect(out);
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.25, t0 + 0.02); g.gain.setValueAtTime(0.25, t0 + 0.38); g.gain.linearRampToValueAtTime(0.0001, t0 + 0.42);
      o.start(t0); o.stop(t0 + 0.45);
    }
  }),
  room: () => render(8, (c, out) => {
    const n = c.createBufferSource(); n.buffer = noiseBuf(c, 8, 2, true); const f = lp(c, 260); const g = c.createGain(); g.gain.value = 0.5;
    n.connect(f).connect(g).connect(out); n.start(0);
    const h = c.createOscillator(); h.frequency.value = 60; const hg = c.createGain(); hg.gain.value = 0.012; h.connect(hg).connect(out); h.start(0); h.stop(8);
  }, 2),
  wind: () => render(12, (c, out) => {
    const n = c.createBufferSource(); n.buffer = noiseBuf(c, 12, 2); const f = bp(c, 420, 1.6);
    const l = c.createOscillator(); l.frequency.value = 1 / 6; const lg = c.createGain(); lg.gain.value = 180; l.connect(lg).connect(f.frequency);
    const g = c.createGain(); g.gain.setValueAtTime(0.0, 0); g.gain.linearRampToValueAtTime(0.25, 3); g.gain.linearRampToValueAtTime(0.08, 7); g.gain.linearRampToValueAtTime(0.3, 9.5); g.gain.linearRampToValueAtTime(0.0, 12);
    n.connect(f).connect(g).connect(out); n.start(0); l.start(0); l.stop(12);
  }, 2),
  drone: () => render(10, (c, out) => {
    for (const [fq, a] of [[41.2, 0.5], [43.65, 0.4], [82.4, 0.15], [87.3, 0.1], [155.6, 0.04]]) {
      const o = c.createOscillator(); o.frequency.value = fq; const g = c.createGain(); g.gain.value = a; o.connect(g).connect(out); o.start(0); o.stop(10);
    }
  }),
};

// ---------------- music (original, generated here: no copyright) ----------------
function makeIR(c, sec) {
  const ir = c.createBuffer(2, Math.floor(sec * c.sampleRate), c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / c.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t / sec, 3); } }
  return ir;
}
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const MUSIC = {
  // broken music-box lullaby over a low drone
  title: () => render(32, (c, out) => {
    const bus = c.createGain(); bus.gain.value = 0.9; bus.connect(out);
    const rv = c.createConvolver(); rv.buffer = makeIR(c, 4.5); const rvg = c.createGain(); rvg.gain.value = 0.55; rv.connect(rvg).connect(out);
    const dr = c.createGain(); dr.gain.value = 0.0; dr.connect(bus);
    dr.gain.setValueAtTime(0, 0); dr.gain.linearRampToValueAtTime(0.11, 4); dr.gain.setValueAtTime(0.11, 28); dr.gain.linearRampToValueAtTime(0.0, 32);
    const lpf = lp(c, 240, 2); lpf.connect(dr);
    const lfo = c.createOscillator(); lfo.frequency.value = 0.07; const lg = c.createGain(); lg.gain.value = 120; lfo.connect(lg).connect(lpf.frequency); lfo.start(0); lfo.stop(32);
    for (const f of [55, 55.35, 82.4, 116.5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lpf); o.start(0); o.stop(32); }
    // lullaby (A minor, with a wrong note that keeps coming back)
    const mel = [69, 72, 76, 75, 76, 72, 69, null, 67, 71, 74, 72, 71, 67, 64, null, 69, 72, 76, 77, 76, 75, 72, 69, 68, null, 64, null, 63, null, null, null];
    const step = 0.82;
    mel.forEach((m, i) => {
      if (m === null) return;
      const t = 1.2 + i * step * (1 + (i % 7 === 6 ? 0.18 : 0)) + (Math.random() - 0.5) * 0.04;
      if (t > 29) return;
      const f = mtof(m) * Math.pow(2, (Math.random() - 0.5) * 0.18 / 12) * (i > 24 ? 0.985 : 1); // drifting out of tune
      for (const [mul, a, dec] of [[1, 0.22, 1.6], [2.0, 0.07, 0.7], [3.01, 0.04, 0.4], [4.2, 0.02, 0.25]]) {
        const o = c.createOscillator(); o.frequency.value = f * mul;
        const g = c.createGain(); o.connect(g); g.connect(bus); g.connect(rv);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
        o.start(t); o.stop(t + dec + 0.05);
      }
    });
    // a distant breath of choir now and then
    for (const t0 of [9, 21]) {
      const n = noiseSrc(c, 6), g = c.createGain(), mix = c.createGain(); mix.connect(g); g.connect(rv); g.connect(bus);
      for (const fq of [520, 880, 2400]) n.connect(bp(c, fq, 12)).connect(mix);
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.18, t0 + 2.5); g.gain.linearRampToValueAtTime(0.0001, t0 + 5.5);
      n.start(t0);
    }
  }, 2),
  // relentless pulse + tremolo cluster for the chase
  chase: () => render(13.714, (c, out) => {
    const D = 13.714, beat = 60 / 140;
    const bus = c.createDynamicsCompressor(); bus.threshold.value = -16; bus.ratio.value = 5; bus.connect(out);
    for (let i = 0; i * beat < D - 0.01; i++) {
      const t = i * beat;
      const o = c.createOscillator(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
      const g = c.createGain(); o.connect(g).connect(bus); env(c, g, t, 0.003, i % 4 === 0 ? 1.0 : 0.65, 0.3); o.start(t); o.stop(t + 0.4);
      if (i % 2 === 1) { const n = noiseSrc(c, 0.3), f = bp(c, 3200, 3), ng = c.createGain(); n.connect(f).connect(ng).connect(bus); env(c, ng, t, 0.002, 0.25, 0.09); n.start(t); }
      if (i % 8 === 7) { const n = noiseSrc(c, 0.5), f = bp(c, 600, 1.5), ng = c.createGain(); n.connect(f).connect(ng).connect(bus); env(c, ng, t + beat * 0.5, 0.002, 0.5, 0.2); n.start(t + beat * 0.5); }
    }
    const trem = c.createOscillator(); trem.frequency.value = 140 / 60 * 4; const tg = c.createGain(); tg.gain.value = 0.5;
    const sg = c.createGain(); sg.gain.value = 0.5; trem.connect(tg).connect(sg.gain); trem.start(0); trem.stop(D);
    const sl = lp(c, 2200, 1); sl.connect(sg).connect(bus);
    for (const [f, a] of [[146.83, 0.09], [155.56, 0.08], [220, 0.06], [233.08, 0.06], [293.66, 0.04], [311.13, 0.035]]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = c.createGain(); g.gain.value = a; o.connect(g).connect(sl); o.start(0); o.stop(D);
    }
    const hi = c.createOscillator(); hi.frequency.setValueAtTime(1400, 0); hi.frequency.linearRampToValueAtTime(1550, D);
    const hv = c.createOscillator(); hv.frequency.value = 7; const hvg = c.createGain(); hvg.gain.value = 18; hv.connect(hvg).connect(hi.frequency);
    const hg = c.createGain(); hg.gain.value = 0.025; hi.connect(hg).connect(bus); hi.start(0); hv.start(0); hi.stop(D); hv.stop(D);
  }, 2),
};
export async function loadMusic(ctx, name, manifest = {}) {
  const url = manifest.music && manifest.music[name];
  if (url) {
    try { const r = await fetch(url); if (r.ok) return await ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) {}
  }
  return MUSIC[name]();
}

export class AudioEngine {
  constructor() { this.ready = false; this.buf = {}; this.voices = new Set(); }
  async init(onProgress, manifest = {}) {
    this.manifest = manifest;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = window.__ac || new AC({ latencyHint: 'interactive' });
    const ctx = this.ctx;
    try { await ctx.resume(); } catch (e) {}
    this.master = ctx.createGain(); this.master.gain.value = 1;
    this.vol = ctx.createGain(); this.vol.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4;
    this.master.connect(this.vol).connect(comp).connect(ctx.destination);
    // reverb
    this.reverb = ctx.createConvolver();
    const ir = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lpv = 0;
      for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate; lpv += (Math.random() * 2 - 1 - lpv) * (0.6 - t * 0.2); d[i] = lpv * Math.pow(1 - t / 2.6, 2.4) * (t < 0.012 ? t / 0.012 : 1); }
    }
    this.reverb.buffer = ir;
    this.wet = ctx.createGain(); this.wet.gain.value = 0.55;
    this.reverb.connect(this.wet).connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    this.amb = ctx.createGain(); this.amb.gain.value = 1; this.amb.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0; this.musicBus.connect(this.master);
    this.music = {}; this.musicV = null; this.musicName = null;

    const jobs = [
      ...[0, 1, 2, 3, 4, 5].map((i) => ['step' + i, () => SYN.step(false)]),
      ...[0, 1, 2, 3].map((i) => ['run' + i, () => SYN.step(true)]),
      ...[0, 1, 2, 3].map((i) => ['mstep' + i, () => SYN.mstep(false)]),
      ...[0, 1].map((i) => ['mdrag' + i, () => SYN.mstep(true)]),
      ...[0, 1, 2, 3].map((i) => ['creak' + i, SYN.creak]),
      ['slam', SYN.slam], ['sting', SYN.sting], ['scream', SYN.scream],
      ['mbreath0', SYN.mbreath], ['mbreath1', SYN.mbreath],
      ['pin', () => SYN.pbreath(true)], ['pout', () => SYN.pbreath(false)],
      ['heart', SYN.heart], ['click', SYN.click], ['knock0', SYN.knock], ['knock1', SYN.knock],
      ['drip', SYN.drip], ['slide', SYN.slide], ['rattle', SYN.rattle], ['whisper', SYN.whisper],
      ['thud', SYN.thud], ['buzz', SYN.buzz], ['glass0', SYN.glass], ['glass1', SYN.glass], ['can', SYN.can], ['bottle', SYN.bottle], ['clank', SYN.clank], ['locker', SYN.locker], ['gasp', SYN.gasp], ['pickup', SYN.pickup], ['crunch', SYN.crunch],
      ['room', SYN.room], ['wind', SYN.wind], ['drone', SYN.drone],
    ];
    // recorded sounds listed in assets/manifest.json win; synthesis only fills what's missing
    const files = (manifest.audio || []);
    await Promise.all(files.map(async (k) => { const b = await this.#tryFile(k); if (b) this.buf[k] = b; }));
    const base = (k) => k.replace(/\d+$/, '');
    const recorded = new Set(Object.keys(this.buf).map(base));
    for (let i = 0; i < jobs.length; i++) {
      const [name, fn] = jobs[i];
      const covered = recorded.has(base(name)) || ((name === 'pin' || name === 'pout') && recorded.has('pbreath'));
      if (!this.buf[name] && !covered) this.buf[name] = await fn();
      onProgress && onProgress((i + 1) / jobs.length);
    }
    this.recorded = recorded;
    try { this.music.chase = await loadMusic(ctx, 'chase', manifest); } catch (e) { console.warn('music', e); }
    this.ready = true;
  }
  playMusic(name, vol = 0.55, fade = 0.6) {
    if (!this.ready || !this.music[name]) return;
    const t = this.ctx.currentTime;
    if (this.musicName !== name) {
      if (this.musicV) { const old = this.musicV; old.g.gain.setTargetAtTime(0, t, 0.3); setTimeout(() => { try { old.src.stop(); } catch (e) {} }, 2000); }
      const src = this.ctx.createBufferSource(); src.buffer = this.music[name]; src.loop = true;
      const g = this.ctx.createGain(); g.gain.value = 1; src.connect(g).connect(this.musicBus); src.start(t);
      this.musicV = { src, g }; this.musicName = name;
    }
    this.musicBus.gain.cancelScheduledValues(t); this.musicBus.gain.setTargetAtTime(vol, t, fade / 3);
  }
  stopMusic(fade = 2.5) {
    if (!this.musicV) return;
    const t = this.ctx.currentTime, v = this.musicV;
    this.musicBus.gain.cancelScheduledValues(t); this.musicBus.gain.setTargetAtTime(0, t, fade / 3);
    this.musicV = null; this.musicName = null;
    setTimeout(() => { try { v.src.stop(); } catch (e) {} }, fade * 1500);
  }
  async #tryFile(name) {
    if (!(this.manifest.audio || []).includes(name)) return null;
    try {
      const r = await fetch(`assets/audio/${name}.mp3`);
      if (!r.ok) return null;
      return await this.ctx.decodeAudioData(await r.arrayBuffer());
    } catch (e) { return null; }
  }
  has(base) { return this.recorded && this.recorded.has(base); }
  setVolume(v) { if (this.vol) this.vol.gain.value = v; }
  listener(cam) {
    if (!this.ready) return;
    const L = this.ctx.listener, p = cam.position;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    if (L.positionX) {
      const t = this.ctx.currentTime;
      L.positionX.setValueAtTime(p.x, t); L.positionY.setValueAtTime(p.y, t); L.positionZ.setValueAtTime(p.z, t);
      L.forwardX.setValueAtTime(f.x, t); L.forwardY.setValueAtTime(f.y, t); L.forwardZ.setValueAtTime(f.z, t);
      L.upX.setValueAtTime(u.x, t); L.upY.setValueAtTime(u.y, t); L.upZ.setValueAtTime(u.z, t);
    } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
  }
  // play('creak', {pos, vol, rate, wet, loop, bus})
  play(name, o = {}) {
    if (!this.ready) return null;
    const ctx = this.ctx;
    // no pile-ups: breaths/heartbeats wait for the last one to finish; one-off effects replace the previous one
    const grp = name.replace(/\d+$/, '');
    const SKIP = { pbreath: 1, pin: 1, pout: 1, heart: 1, mbreath: 1, gasp: 1, buzz: 1, whisper: 1, drip: 1 };
    const EXCL = { scream: 1, sting: 1, creak: 1, knock: 1, slide: 1, locker: 1, can: 1, glass: 1, bottle: 1, clank: 1, thud: 1, rattle: 1, slam: 1, crunch: 1 };
    this.groups = this.groups || {};
    const prev = this.groups[grp];
    if (prev && prev.alive && !o.loop) {
      if (SKIP[grp]) return null;
      if (EXCL[grp]) prev.stop(0.04);
    }
    let key = name;
    if (!this.buf[key]) { const vs = Object.keys(this.buf).filter((k) => k.startsWith(name) && /\d$/.test(k)); if (!vs.length) return null; key = vs[(Math.random() * vs.length) | 0]; }
    const src = ctx.createBufferSource(); src.buffer = this.buf[key];
    src.playbackRate.value = o.rate || 1; src.loop = !!o.loop;
    const g = ctx.createGain(); g.gain.value = o.vol ?? 1;
    let node = src.connect(g);
    let panner = null;
    if (o.pos) {
      panner = ctx.createPanner();
      panner.panningModel = 'HRTF'; panner.distanceModel = 'inverse';
      panner.refDistance = o.ref || 1.4; panner.rolloffFactor = o.rolloff || 1.3; panner.maxDistance = 80;
      panner.positionX ? (panner.positionX.value = o.pos.x, panner.positionY.value = o.pos.y, panner.positionZ.value = o.pos.z) : panner.setPosition(o.pos.x, o.pos.y, o.pos.z);
      node = node.connect(panner);
    }
    node.connect(o.bus === 'amb' ? this.amb : this.sfx);
    const wet = ctx.createGain(); wet.gain.value = o.wet ?? 0.5; node.connect(wet).connect(this.reverb);
    src.start(ctx.currentTime + (o.delay || 0));
    const v = { src, g, panner, setPos: (p) => { if (panner && panner.positionX) { panner.positionX.value = p.x; panner.positionY.value = p.y; panner.positionZ.value = p.z; } }, stop: (f = 0.05) => { try { g.gain.setTargetAtTime(0, ctx.currentTime, f); src.stop(ctx.currentTime + f * 6); } catch (e) {} } };
    v.alive = true;
    this.voices.add(v); src.onended = () => { v.alive = false; this.voices.delete(v); };
    if (!o.loop) this.groups[grp] = v;
    return v;
  }
  startAmbience() {
    const rec = this.has('room');
    this.roomV = this.play('room', { loop: true, vol: rec ? 0.28 : 0.55, bus: 'amb', wet: 0 });
    this.windV = this.play('wind', { loop: true, vol: rec ? 0.22 : 0.5, bus: 'amb', wet: 0.2, pos: new THREE.Vector3(6, 2, -20), ref: 8 });
    this.droneV = this.play('drone', { loop: true, vol: 0.0, bus: 'amb', wet: 0 });
  }
  // the tension bed only creeps in when things are bad
  setTension(t) { if (this.droneV) this.droneV.g.gain.setTargetAtTime(Math.max(0, t - 0.55) * 0.3, this.ctx.currentTime, 2.5); }
  // hard silence: everything drops out
  cut() { const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(0.0, t, 0.012); }
  duck(v) { const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(v, t, 0.05); }
  restore(fast = true) { const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(1, t, fast ? 0.005 : 0.8); }
  suspend() { try { this.ctx && this.ctx.suspend(); } catch (e) {} }
  resume() { try { this.ctx && this.ctx.resume(); } catch (e) {} }
}
