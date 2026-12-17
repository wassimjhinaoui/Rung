// Star-delta starter: a big fan motor that would pull too much current if it
// started straight on full voltage. Main contactor KM feeds it; star KY starts
// it gently; after a few seconds KD swaps it to delta for full power.
// Star and delta closed together short the supply. Real contactors are slow
// to let go, so in the later goals the changeover needs a short pause.
import { pressed, between, type Machine, type Scenario } from './machine';

export const STAR_TOP = 0.8;   // speed star can reach
const STAR_RATE = 0.35;        // speed per second
const DELTA_RATE = 0.5;
const COAST = 0.25;            // slowing down with no power
export const JOLT_BELOW = 0.6; // delta below this speed: current spike
export const PULL_IN = 0.04;   // contactor closes this long after its coil
export const DROP_OUT = 0.1;   // and opens this long after
const GRACE = 0.4;

type End = 'off' | 'star' | 'delta';
export interface StarExt { start: boolean; stop: boolean; ol: boolean }
export interface StarExpect { end: End; slow: boolean }
export type StarScenario = Scenario<StarExt, null, StarExpect>;

interface Contactor { on: boolean; lag: number }
interface W {
  speed: number; angle: number;
  km: Contactor; ky: Contactor; kd: Contactor;
  armed: boolean; everStarted: boolean; disarm: 'none' | 'stop' | 'trip';
  unarmed: number; wasOn: boolean;
}

function follow(c: Contactor, coil: boolean, slow: boolean, dt: number) {
  if (!slow) { c.on = coil; c.lag = 0; return; }
  if (coil === c.on) { c.lag = 0; return; }
  c.lag += dt;
  if (c.lag >= (coil ? PULL_IN : DROP_OUT)) { c.on = coil; c.lag = 0; }
}

const contactor = (): Contactor => ({ on: false, lag: 0 });

export const starter: Machine<W, StarExt, null, StarExpect> = {
  id: 'starter',
  drive: {
    controls: [{ id: 'START', kind: 'hold' }, { id: 'STOP', kind: 'hold' }, { id: 'OL', kind: 'toggle' }],
    scenario: { id: 'drive', start: null, ext: () => ({ start: false, stop: false, ol: false }), duration: Infinity, expect: { end: 'off', slow: true } },
    makeExt: () => (c) => ({ start: !!c.START, stop: !!c.STOP, ol: !!c.OL }),
  },
  inputs: ['START', 'STOP', 'OL'],
  outputs: ['KM', 'KY', 'KD'],
  init: () => ({
    speed: 0, angle: 0, km: contactor(), ky: contactor(), kd: contactor(),
    armed: false, everStarted: false, disarm: 'none', unarmed: 0, wasOn: false,
  }),
  sense: (_w, ext) => ({ START: ext.start, STOP: ext.stop, OL: ext.ol }),
  act(w, o, ext, dt, sc) {
    // what the operator and the overload relay ask for
    if (ext.stop) { w.armed = false; w.disarm = 'stop'; }
    else if (ext.ol) { w.armed = false; w.disarm = 'trip'; }
    else if (ext.start) { w.armed = true; w.everStarted = true; }

    const slow = sc.expect.slow;
    follow(w.km, !!o.KM, slow, dt);
    follow(w.ky, !!o.KY, slow, dt);
    follow(w.kd, !!o.KD, slow, dt);
    const { km, ky, kd } = w;

    if (km.on) w.wasOn = true;
    // both asked for at once is a logic error; both still closed only because
    // star had not let go yet is the changeover with no pause
    if (ky.on && kd.on) return o.KY && o.KD ? 'short' : 'gapShort';

    if (km.on && !w.armed) {
      w.unarmed += dt;
      if (w.unarmed > GRACE) {
        if (!w.everStarted) return 'unasked';
        if (w.disarm === 'stop') return 'noStop';
        return ext.ol ? 'overload' : 'autoRestart';
      }
    } else w.unarmed = 0;

    if (km.on && kd.on && w.speed < JOLT_BELOW) return 'jolt';
    if (km.on && ky.on) w.speed = Math.min(STAR_TOP, w.speed + STAR_RATE * dt);
    else if (km.on && kd.on) w.speed = Math.min(1, w.speed + DELTA_RATE * dt);
    else w.speed = Math.max(0, w.speed - COAST * dt);
    w.angle = (w.angle + w.speed * dt * 900) % 360;
    return null;
  },
  end(w, _o, sc) {
    const { km, ky, kd } = w;
    const e = sc.expect.end;
    if (e === 'off') return km.on || ky.on || kd.on ? 'noStop' : null;
    if (!km.on) return w.wasOn ? 'noHold' : 'noStart';
    if (e === 'star') return ky.on && !kd.on ? null : 'noStar';
    if (kd.on && !ky.on) return null;
    return ky.on ? 'stuckStar' : 'noStar';
  },
  view: (w, ext) => ({
    speed: w.speed, angle: w.angle, km: w.km.on, ky: w.ky.on, kd: w.kd.on,
    start: ext.start, stop: ext.stop, ol: ext.ol,
  }),
};

function sc(id: string, o: { start: number[]; stop?: number[]; ol?: [number, number]; end: End; slow?: boolean; duration: number }): StarScenario {
  return {
    id, start: null, duration: o.duration, expect: { end: o.end, slow: !!o.slow },
    ext: (t) => ({ start: pressed(t, o.start), stop: pressed(t, o.stop ?? []), ol: !!o.ol && between(t, o.ol[0], o.ol[1]) }),
  };
}

export const STAR_SCENARIOS = {
  start: sc('start', { start: [0.5], end: 'star', duration: 3 }),
  startStop: sc('startStop', { start: [0.5], stop: [2], end: 'off', duration: 3.5 }),
  full: sc('full', { start: [0.5], end: 'delta', duration: 6 }),
  fullStop: sc('fullStop', { start: [0.5], stop: [5], end: 'off', duration: 6.5 }),
  gap: sc('gap', { start: [0.5], end: 'delta', slow: true, duration: 6 }),
  gapStop: sc('gapStop', { start: [0.5], stop: [5], end: 'off', slow: true, duration: 6.5 }),
  // the motor overheats, the overload relay trips, then cools and resets;
  // it must stay off until someone presses Start again
  trip: sc('trip', { start: [0.5, 8.5], ol: [5, 6.5], end: 'star', slow: true, duration: 10 }),
};
