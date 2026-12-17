// Sump pump station: rain and drains fill an underground pit; two pumps
// empty it. Floats: LO (some water), HI (time to pump), HIHI (almost full).
// The pumps take turns so they wear evenly. A tripped pump (F1, F2) does
// nothing however hard you ask it. In a storm one pump cannot keep up.
import { between, type Machine, type Scenario } from './machine';

export const LO_AT = 0.2;
export const HI_AT = 0.7;
export const HIHI_AT = 0.88;
/** a float switch drops out a little below where it tripped */
const DEADBAND = 0.08;
const PUMP_RATE = 0.45;  // pit per second, each pump
const RAIN = 0.2;        // normal inflow
const STORM = 0.6;
const DRY_AT = 0.08;
const GRACE = 0.4;

export interface SumpExt { storm: boolean; f1: boolean; f2: boolean }
export interface SumpExpect { alternate: boolean }
export type SumpScenario = Scenario<SumpExt, null, SumpExpect>;

interface W {
  level: number; hi: boolean; spin1: number; spin2: number;
  was1: boolean; was2: boolean;
  /** each start: which pump, and whether the other one could have run */
  starts: { p: 1 | 2; otherOk: boolean }[];
  both: number; bothOk: boolean; dry: number;
}

export const sump: Machine<W, SumpExt, null, SumpExpect> = {
  id: 'sump',
  drive: {
    controls: [{ id: 'STORM', kind: 'toggle' }, { id: 'F1', kind: 'toggle' }, { id: 'F2', kind: 'toggle' }],
    scenario: { id: 'drive', start: null, ext: () => ({ storm: false, f1: false, f2: false }), duration: Infinity, expect: { alternate: false } },
    makeExt: () => (c) => ({ storm: !!c.STORM, f1: !!c.F1, f2: !!c.F2 }),
  },
  inputs: ['LO', 'HI', 'HIHI', 'F1', 'F2'],
  outputs: ['P1', 'P2'],
  init: () => ({ level: 0.3, hi: false, spin1: 0, spin2: 0, was1: false, was2: false, starts: [], both: 0, bothOk: false, dry: 0 }),
  sense: (w, ext) => ({ LO: w.level > LO_AT, HI: w.hi, HIHI: w.level >= HIHI_AT, F1: ext.f1, F2: ext.f2 }),
  act(w, o, ext, dt, sc) {
    // a pump runs only if asked and not tripped
    const run1 = !!o.P1 && !ext.f1;
    const run2 = !!o.P2 && !ext.f2;
    if (run1 && !w.was1) w.starts.push({ p: 1, otherOk: !ext.f2 && !run2 });
    if (run2 && !w.was2) w.starts.push({ p: 2, otherOk: !ext.f1 && !run1 });
    w.was1 = run1; w.was2 = run2;

    const n = (run1 ? 1 : 0) + (run2 ? 1 : 0);
    w.level += ((ext.storm ? STORM : RAIN) - n * PUMP_RATE) * dt;
    if (w.level >= HI_AT) w.hi = true;
    else if (w.level < HI_AT - DEADBAND) w.hi = false;
    if (w.level >= HIHI_AT) w.bothOk = true;
    if (n === 0) w.bothOk = false;
    if (run1) w.spin1 = (w.spin1 + dt * 720) % 360;
    if (run2) w.spin2 = (w.spin2 + dt * 720) % 360;

    if (w.level >= 1) {
      w.level = 1;
      const asked = !!o.P1 || !!o.P2;
      if (asked && n === 0) return 'deadPump';
      return n === 1 ? 'overwhelmed' : 'flood';
    }
    w.dry = n > 0 && w.level < DRY_AT ? w.dry + dt : 0;
    if (w.dry > 0.3) return 'dryRun';
    w.level = Math.max(0, w.level);

    if (sc.id !== 'drive') {
      w.both = n === 2 && !w.bothOk ? w.both + dt : 0;
      if (w.both > GRACE) return 'twoPumps';
    }
    return null;
  },
  end(w, _o, sc) {
    if (!w.starts.length) return 'flood';
    if (!sc.expect.alternate) return null;
    for (let i = 1; i < w.starts.length; i++) {
      const a = w.starts[i - 1], b = w.starts[i];
      if (a.p === b.p && b.otherOk) return 'sameOne';
    }
    return null;
  },
  view: (w, ext) => ({ level: w.level, spin1: w.spin1, spin2: w.spin2, storm: ext.storm, f1: ext.f1, f2: ext.f2 }),
};

function sc(id: string, o: { duration: number; alternate: boolean; storm?: [number, number]; f1?: [number, number]; f2?: [number, number] }): SumpScenario {
  const on = (r: [number, number] | undefined, t: number) => !!r && between(t, r[0], r[1]);
  return {
    id, start: null, duration: o.duration, expect: { alternate: o.alternate },
    ext: (t) => ({ storm: on(o.storm, t), f1: on(o.f1, t), f2: on(o.f2, t) }),
  };
}

// one cycle: about 2 s pumping down, 2.5 s filling back up to the high float
export const SUMP_SCENARIOS = {
  pumpDown: sc('pumpDown', { duration: 10, alternate: false }),
  turns: sc('turns', { duration: 15, alternate: true }),
  trip1: sc('trip1', { duration: 15, alternate: true, f1: [0, 99] }),
  // pump 2 trips half way through the test and stays tripped
  trip2: sc('trip2', { duration: 15, alternate: true, f2: [5, 99] }),
  storm: sc('storm', { duration: 16, alternate: true, storm: [3, 10] }),
};
