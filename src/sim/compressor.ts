// Air compressor: a motor pumps air into a receiver tank, tools on the line use it.
// A pressure transmitter (0 to 10 bar) gives the PLC a number, not an on/off
// signal. If its wire breaks, the reading falls below the range, the way a
// broken 4-20 mA loop reads 0 mA.
import { between, type Machine, type Scenario } from './machine';

export const PUMP_RATE = 1.3;      // bar per second the compressor adds
export const LOW = 4;              // tools stall below this
export const RELIEF = 9.5;         // the safety valve blows above this
export const BROKEN = -2.5;        // what a broken wire reads
export const START_WINDOW = 10;    // seconds
export const MAX_STARTS = 3;       // starts allowed in that window
export const FAULT_TIME = 1;       // seconds to react to a broken wire

interface W {
  p: number; comp: boolean; fault: boolean; starts: number[]; t: number;
  noFaultFor: number; blindFor: number; broken: boolean; use: number;
}
export interface CompExt { use: number; broken: boolean }
export interface CompExpect { cycles: boolean }
export type CompScenario = Scenario<CompExt, number, CompExpect>;

export const compressor: Machine<W, CompExt, number, CompExpect> = {
  id: 'compressor',
  drive: {
    controls: [{ id: 'TOOLS', kind: 'toggle' }, { id: 'WIRE', kind: 'toggle' }],
    scenario: { id: 'drive', start: 7, duration: Infinity, expect: { cycles: true }, ext: () => ({ use: 0.4, broken: false }) },
    makeExt: () => (c) => ({ use: c.TOOLS ? 1 : 0.4, broken: !!c.WIRE }),
  },
  inputs: [],
  analog: [{ id: 'P', min: -1, max: 10, step: 0.5, unit: 'bar' }],
  outputs: ['COMP', 'FAULT'],
  init: (sc) => ({ p: sc.start, comp: false, fault: false, starts: [], t: 0, noFaultFor: 0, blindFor: 0, broken: false, use: 0 }),
  sense: () => ({}),
  senseNum: (w, ext) => ({ P: ext.broken ? BROKEN : Math.round(w.p * 100) / 100 }),
  act(w, o, ext, dt, sc) {
    w.t += dt;
    w.broken = ext.broken;
    w.use = ext.use;
    if (o.COMP && !w.comp) w.starts.push(w.t);
    w.comp = !!o.COMP;
    w.fault = !!o.FAULT;
    w.p = Math.max(0, w.p + ((o.COMP ? PUMP_RATE : 0) - ext.use) * dt);

    if (w.p > RELIEF) return 'overPressure';
    // once the fault lamp is on, running out of air is expected
    if (w.p < LOW && !o.FAULT) return 'lowAir';
    w.starts = w.starts.filter((s) => w.t - s <= START_WINDOW);
    if (sc.expect.cycles && w.starts.length > MAX_STARTS) return 'shortCycle';

    if (o.FAULT && !ext.broken) return 'falseFault';
    w.noFaultFor = ext.broken && !o.FAULT ? w.noFaultFor + dt : 0;
    if (w.noFaultFor > FAULT_TIME) return 'noFault';
    w.blindFor = ext.broken && o.COMP ? w.blindFor + dt : 0;
    if (w.blindFor > FAULT_TIME) return 'blindRun';
    return null;
  },
  end: () => null,
  view: (w, ext) => ({
    p: w.p, comp: w.comp, fault: w.fault, broken: ext.broken, use: ext.use,
    reading: ext.broken ? BROKEN : w.p,
  }),
};

function sc(id: string, o: { duration: number; heavy?: [number, number]; breakAt?: number; cycles: boolean }): CompScenario {
  return {
    id,
    start: 7,
    duration: o.duration,
    expect: { cycles: o.cycles },
    ext: (t) => ({
      use: o.heavy && between(t, o.heavy[0], o.heavy[1]) ? 1 : 0.4,
      broken: o.breakAt != null && t >= o.breakAt,
    }),
  };
}

export const COMP_SCENARIOS = {
  steady: sc('steady', { duration: 12, cycles: false }),
  cycles: sc('cycles', { duration: 20, cycles: true }),
  busy: sc('busy', { duration: 20, heavy: [5, 13], cycles: true }),
  wire: sc('wire', { duration: 12, breakAt: 6, cycles: true }),
};
