// Small synthesized sounds and vibration. No audio files to download.
import { save } from './state';

let ctx: AudioContext | null = null;

function tone(freq: number, start: number, len: number, type: OscillatorType = 'square', vol = 0.06) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t = ctx.currentTime + start;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}

const SOUNDS = {
  tap: () => tone(880, 0, 0.04, 'triangle', 0.04),
  place: () => { tone(520, 0, 0.05, 'triangle'); tone(780, 0.04, 0.06, 'triangle'); },
  pass: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.18, 'triangle', 0.07)),
  fail: () => { tone(110, 0, 0.35, 'sawtooth', 0.07); tone(104, 0.02, 0.35, 'square', 0.04); },
  unlock: () => [784, 988, 1319].forEach((f, i) => tone(f, i * 0.07, 0.25, 'sine', 0.07)),
  step: () => tone(660, 0, 0.03, 'triangle', 0.03),
};

const BUZZ: Partial<Record<keyof typeof SOUNDS, number | number[]>> = {
  place: 12, pass: [20, 60, 20, 60, 40], fail: [80, 40, 120], unlock: [15, 40, 15],
};

export function play(name: keyof typeof SOUNDS) {
  const { sound, haptics } = save.peek().settings;
  if (sound) {
    try {
      ctx ??= new AudioContext();
      if (ctx.state === 'suspended') void ctx.resume();
      SOUNDS[name]();
    } catch { /* no audio on this device */ }
  }
  const b = BUZZ[name];
  if (haptics && b && 'vibrate' in navigator) navigator.vibrate(b);
}
