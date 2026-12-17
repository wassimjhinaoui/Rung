// Box packer: a belt carries boxes to its end, where they drop into a crate.
// The EYE sensor sees each box as it falls.
import { pressed, between, type Machine, type Scenario } from './machine';

export const BELT_SPEED = 0.4; // belt lengths per second
export const FALL_TIME = 0.25;
export const SPACING = 0.35;
export const CRATE_SIZE = 3;

interface W {
  boxes: number[]; falling: number[]; inCrate: number; crates: number;
  stopReq: boolean; stopT: number; fullBad: number; belt: boolean; full: boolean; nextWas: boolean;
}
export interface PackExt { start: boolean; stop: boolean; next: boolean }
export interface PackExpect {
  /** false = a big bin with no limit (first goal) */
  crate: boolean;
  checkFull: boolean;
  end: 'running' | 'full' | 'stopped';
  crates?: number;
}
export type PackScenario = Scenario<PackExt, null, PackExpect>;

export const packer: Machine<W, PackExt, null, PackExpect> = {
  id: 'packer',
  drive: {
    controls: [{ id: 'START', kind: 'hold' }, { id: 'STOP', kind: 'hold' }, { id: 'NEXT', kind: 'hold' }],
    scenario: { id: 'drive', start: null, ext: () => ({ start: false, stop: false, next: false }), duration: Infinity, expect: { crate: true, checkFull: false, end: 'running' } },
    makeExt: () => (c) => ({ start: !!c.START, stop: !!c.STOP, next: !!c.NEXT }),
  },
  inputs: ['START', 'STOP', 'EYE', 'NEXT'],
  outputs: ['BELT', 'FULL'],
  init: () => ({
    boxes: [0.15, 0.5, 0.85], falling: [], inCrate: 0, crates: 1,
    stopReq: false, stopT: 0, fullBad: 0, belt: false, full: false, nextWas: false,
  }),
  sense: (w, ext) => ({ START: ext.start, STOP: ext.stop, NEXT: ext.next, EYE: w.falling.length > 0 }),
  act(w, o, ext, dt, sc) {
    w.belt = !!o.BELT;
    w.full = !!o.FULL;
    // the worker swaps in an empty crate when pressing Next
    if (ext.next && !w.nextWas) { w.inCrate = 0; w.crates++; }
    w.nextWas = ext.next;

    w.falling = w.falling.map((f) => f + dt).filter((f) => f < FALL_TIME);
    if (o.BELT) {
      w.boxes = w.boxes.map((b) => b + BELT_SPEED * dt);
      const off = w.boxes.filter((b) => b >= 1);
      w.boxes = w.boxes.filter((b) => b < 1);
      for (let i = 0; i < off.length; i++) {
        w.falling.push(0);
        w.inCrate++;
        if (sc.expect.crate && w.inCrate > CRATE_SIZE) return 'overflow';
      }
      if (Math.min(1, ...w.boxes) >= SPACING) w.boxes.push(0);
    }

    // once Stop is pressed the belt must halt within a quarter second
    if (ext.stop) w.stopReq = true;
    if (!o.BELT) { w.stopReq = false; w.stopT = 0; }
    if (w.stopReq && (w.stopT += dt) > 0.25) return 'stopIgnored';

    if (sc.expect.checkFull) {
      const want = w.inCrate >= CRATE_SIZE;
      w.fullBad = !!o.FULL !== want ? w.fullBad + dt : 0;
      if (w.fullBad > 1) return want ? 'noFull' : 'falseFull';
    }
    return null;
  },
  end(w, o, sc) {
    const e = sc.expect;
    if (e.end === 'running') return o.BELT ? null : 'beltIdle';
    if (e.end === 'stopped') return o.BELT ? 'stopIgnored' : null;
    if (o.BELT) return 'overflow';
    if (w.inCrate < CRATE_SIZE) return 'halfEmpty';
    if (e.crates && w.crates < e.crates) return 'halfEmpty';
    return null;
  },
  view: (w, ext) => ({
    boxes: [...w.boxes], falling: [...w.falling], inCrate: w.inCrate, belt: w.belt, full: w.full,
    start: ext.start, stop: ext.stop, next: ext.next,
  }),
};

function sc(id: string, o: {
  start?: number[]; stop?: number[]; next?: [number, number]; duration: number; expect: PackExpect;
}): PackScenario {
  return {
    id,
    start: null,
    duration: o.duration,
    expect: o.expect,
    ext: (t) => ({
      start: pressed(t, o.start ?? []),
      stop: pressed(t, o.stop ?? []),
      next: !!o.next && between(t, o.next[0], o.next[1]),
    }),
  };
}

export const PACK_SCENARIOS = {
  startStop: sc('startStop', { start: [0.5, 4], stop: [3], duration: 6, expect: { crate: false, checkFull: false, end: 'running' } }),
  three: sc('three', { start: [0.5], duration: 7, expect: { crate: true, checkFull: true, end: 'full' } }),
  earlyStop: sc('earlyStop', { start: [0.5], stop: [1.2], duration: 5, expect: { crate: true, checkFull: true, end: 'stopped' } }),
  nextCrate: sc('nextCrate', { start: [0.5], next: [4.5, 7], duration: 13, expect: { crate: true, checkFull: true, end: 'full', crates: 2 } }),
};
