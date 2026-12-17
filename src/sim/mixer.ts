// Paint mixer: one Start press runs a batch. Fill with yellow and blue until
// the high sensor, mix for 3 s until it is green, then drain into a can.
// HI sees a full tank, LO sees any paint at all.
import { pressed, type Machine, type Scenario } from './machine';

export const FILL_RATE = 0.4;  // tank per second
export const DRAIN_RATE = 0.5;
export const MIX_TIME = 3;
export const HI_AT = 0.9;
export const LO_AT = 0.05;
const GRACE = 0.3;

interface W {
  level: number; mixed: number; batches: number; started: boolean; draining: boolean; wasDrain: boolean;
  over: number; dry: number; both: number; lastPress: number;
}
export interface MixExt { start: boolean }
export interface MixExpect {
  /** 'full': stop once full; otherwise the number of finished batches wanted */
  end: 'full' | number;
}
export type MixScenario = Scenario<MixExt, null, MixExpect>;

export const mixer: Machine<W, MixExt, null, MixExpect> = {
  id: 'mixer',
  drive: {
    controls: [{ id: 'START', kind: 'hold' }],
    scenario: { id: 'drive', start: null, ext: () => ({ start: false }), duration: Infinity, expect: { end: 99 } },
    makeExt: () => (c) => ({ start: !!c.START }),
  },
  inputs: ['START', 'HI', 'LO'],
  outputs: ['FILL', 'MIX', 'DRAIN'],
  init: () => ({ level: 0, mixed: 0, batches: 0, started: false, draining: false, wasDrain: false, over: 0, dry: 0, both: 0, lastPress: -1 }),
  sense: (w, ext) => ({ START: ext.start, HI: w.level >= HI_AT, LO: w.level > LO_AT }),
  act(w, o, ext, dt, sc) {
    if (ext.start) w.started = true;
    const e = sc.expect.end;
    const drive = sc.id === 'drive';

    if (o.FILL && !w.started && !drive) return 'unasked';
    if (o.FILL && typeof e === 'number' && w.batches >= e && !drive) return 'extraBatch';
    w.both = o.FILL && o.DRAIN ? w.both + dt : 0;
    if (w.both > GRACE) return 'drainFill';

    // draining a tank that was never mixed
    if (o.DRAIN && !w.wasDrain && w.level >= HI_AT - 0.1 && w.mixed < MIX_TIME - GRACE) return 'unmixed';
    w.wasDrain = !!o.DRAIN;

    if (o.FILL) { w.level += FILL_RATE * dt; w.mixed = 0; }
    if (o.DRAIN) {
      w.level = Math.max(0, w.level - DRAIN_RATE * dt);
      if (w.level > HI_AT - 0.1) w.draining = true;
      if (w.draining && w.level <= LO_AT) { w.batches++; w.draining = false; }
    }
    if (o.MIX && w.level >= HI_AT - 0.1) w.mixed += dt;

    w.over = o.FILL && w.level >= 1 ? w.over + dt : 0;
    w.level = Math.min(1, w.level);
    if (w.over > 0.2) return 'overflow';
    w.dry = o.MIX && w.level <= LO_AT ? w.dry + dt : 0;
    if (w.dry > GRACE) return 'dryRun';
    return null;
  },
  end(w, o, sc) {
    const e = sc.expect.end;
    if (e === 'full') return w.level >= HI_AT - 0.05 && !o.FILL ? null : 'notFull';
    return w.batches >= e && !o.FILL && !o.MIX && !o.DRAIN ? null : 'stuck';
  },
  view: (w, ext) => ({ level: w.level, mix: Math.min(1, w.mixed / MIX_TIME), batches: w.batches, start: ext.start }),
};

function sc(id: string, o: { presses: number[]; end: MixExpect['end']; duration: number }): MixScenario {
  return { id, start: null, duration: o.duration, expect: { end: o.end }, ext: (t) => ({ start: pressed(t, o.presses) }) };
}

// one batch: 2.25 s fill, 3 s mix, 1.8 s drain
export const MIX_SCENARIOS = {
  fill: sc('fill', { presses: [0.5], end: 'full', duration: 4.5 }),
  batch: sc('batch', { presses: [0.5], end: 1, duration: 9.5 }),
  // pressed again while it drains: must not start filling into an open drain
  impatient: sc('impatient', { presses: [0.5, 6.3], end: 1, duration: 9.5 }),
  three: sc('three', { presses: [0.5], end: 3, duration: 24 }),
};
