// Small synthesized sounds and vibration. No audio files to download.
// The palette is a control cabinet: relay clicks, a breaker trip, a chime.
import { save } from './state';

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

function setup(c: AudioContext) {
  // a gentle limiter so stacked clicks never clip
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 6;
  out = c.createGain();
  out.gain.value = 0.9;
  out.connect(comp).connect(c.destination);
  noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

const env = (g: GainNode, t: number, vol: number, attack: number, len: number) => {
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
};

/** a pitched note; `to` slides the pitch over its length */
function tone(freq: number, start: number, len: number, o: { type?: OscillatorType; vol?: number; to?: number; attack?: number } = {}) {
  if (!ctx || !out) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  const t = ctx.currentTime + start;
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + len);
  env(g, t, o.vol ?? 0.08, o.attack ?? 0.005, len);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + len + 0.02);
}

/** a burst of filtered noise: clicks, clunks, air */
function noise(start: number, len: number, freq: number, o: { vol?: number; q?: number; type?: BiquadFilterType } = {}) {
  if (!ctx || !out || !noiseBuf) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = o.type ?? 'bandpass';
  f.frequency.value = freq;
  f.Q.value = o.q ?? 1.5;
  const g = ctx.createGain();
  const t = ctx.currentTime + start;
  env(g, t, o.vol ?? 0.2, 0.001, len);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.3);
  src.stop(t + len + 0.02);
}

/** a struck bell: a few inharmonic partials that ring out */
const bell = (f: number, start: number, vol = 0.06) => {
  tone(f, start, 1.1, { vol });
  tone(f * 2.76, start, 0.5, { vol: vol * 0.35 });
  tone(f * 5.4, start, 0.25, { vol: vol * 0.15 });
};

const SOUNDS = {
  tap: () => noise(0, 0.025, 3800, { vol: 0.12, q: 2 }),
  // snapping a part onto the rail: a click with a little body
  place: () => {
    noise(0, 0.03, 2600, { vol: 0.22, q: 2 });
    tone(220, 0, 0.09, { vol: 0.1, to: 110 });
  },
  // a relay pulling in: two tiny clicks, the contact bouncing once
  relay: () => {
    noise(0, 0.012, 3200, { vol: 0.16, q: 3 });
    noise(0.014, 0.01, 2400, { vol: 0.08, q: 3 });
  },
  // the cabinet powering up at the start of a run
  power: () => {
    tone(55, 0, 0.5, { type: 'sawtooth', vol: 0.025, to: 110, attack: 0.15 });
    tone(110, 0.05, 0.45, { vol: 0.03, to: 220, attack: 0.15 });
  },
  step: () => { bell(1318, 0, 0.035); },
  pass: () => {
    [523, 659, 784].forEach((f, i) => bell(f, i * 0.09, 0.05));
    bell(1047, 0.3, 0.06);
    tone(262, 0.3, 0.9, { type: 'triangle', vol: 0.05, attack: 0.02 });
  },
  // a breaker tripping: hard clunk, then the hum dying away
  fail: () => {
    noise(0, 0.06, 900, { vol: 0.35, q: 0.8 });
    tone(120, 0, 0.12, { vol: 0.14, to: 50 });
    tone(100, 0.04, 0.6, { type: 'sawtooth', vol: 0.05, to: 40, attack: 0.01 });
  },
  unlock: () => [784, 988, 1319, 1568].forEach((f, i) => bell(f, i * 0.08, 0.05)),
};

const BUZZ: Partial<Record<keyof typeof SOUNDS, number | number[]>> = {
  tap: 4, place: 12, relay: 6, step: 10, pass: [20, 60, 20, 60, 40], fail: [70, 30, 140], unlock: [15, 40, 15],
};

// relays can switch many times a second; keep it to a pleasant tick rate
const MIN_GAP: Partial<Record<keyof typeof SOUNDS, number>> = { relay: 70 };
const lastAt: Partial<Record<keyof typeof SOUNDS, number>> = {};

export function play(name: keyof typeof SOUNDS) {
  const now = performance.now();
  const gap = MIN_GAP[name];
  if (gap && now - (lastAt[name] ?? -Infinity) < gap) return;
  lastAt[name] = now;
  const { sound, haptics } = save.peek().settings;
  if (sound) {
    try {
      if (!ctx) { ctx = new AudioContext(); setup(ctx); }
      if (ctx.state === 'suspended') void ctx.resume();
      SOUNDS[name]();
    } catch { /* no audio on this device */ }
  }
  const b = BUZZ[name];
  // browsers refuse vibration until the player has touched the page
  if (haptics && b && 'vibrate' in navigator && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(b);
}
