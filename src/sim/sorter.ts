// Sorter: a belt carries tall and short boxes. A height eye upstream spots the
// tall ones; at the pusher, an air cylinder pushes them into a bin. The cylinder
// has two limit switches: IN (rod home) and OUT (rod fully out). Short boxes
// ride on to the end of the belt.
import { type Machine, type Scenario } from './machine';

export const BELT_SPEED = 0.25;   // belt lengths per second
export const TALL_X = 0.35;       // height eye
export const PUSH_X = 0.7;        // pusher and box eye
export const EYE_W = 0.04;        // half width each eye sees
export const ZONE = 0.06;         // half width the rod can reach
export const EXTEND = 1 / 0.6;    // rod travel per second, out
export const RETRACT = 1 / 0.4;   // rod travel per second, back (spring)
export const STALL_AT = 0.4;      // with no air the rod stops here
export const WATCHDOG = 1.6;      // a stuck rod must raise the alarm within this

export interface Box { x: number; tall: boolean }
interface W {
  boxes: Box[]; rod: number; binTall: number; done: number;
  belt: boolean; push: boolean; alarm: boolean; stuckFor: number; pushed: number;
}
export interface SortExt { air: boolean }
export interface SortExpect { stall: boolean }
export type SortScenario = Scenario<SortExt, Box[], SortExpect>;

const eyeSees = (w: W, at: number, tallOnly: boolean) =>
  w.boxes.some((b) => Math.abs(b.x - at) < EYE_W && (!tallOnly || b.tall));

export const sorter: Machine<W, SortExt, Box[], SortExpect> = {
  id: 'sorter',
  drive: {
    controls: [{ id: 'AIR', kind: 'toggle' }],
    scenario: {
      id: 'drive', duration: Infinity, expect: { stall: false }, ext: () => ({ air: true }),
      // a long, uneven stream of boxes for driving by hand
      start: Array.from({ length: 60 }, (_, i) => ({ x: 0.1 - i * 0.45, tall: [1, 0, 0, 1, 1, 0, 1, 0][i % 8] === 1 })),
    },
    // the toggle cuts the air
    makeExt: () => (c) => ({ air: !c.AIR }),
  },
  inputs: ['TALL', 'EYE', 'IN', 'OUT'],
  outputs: ['BELT', 'PUSH', 'ALARM'],
  init: (sc) => ({
    boxes: sc.start.map((b) => ({ ...b })), rod: 0, binTall: 0, done: 0,
    belt: false, push: false, alarm: false, stuckFor: 0, pushed: 0,
  }),
  sense: (w) => ({
    TALL: eyeSees(w, TALL_X, true),
    EYE: eyeSees(w, PUSH_X, false),
    IN: w.rod <= 0.02,
    OUT: w.rod >= 0.98,
  }),
  act(w, o, ext, dt, sc) {
    w.belt = !!o.BELT;
    w.push = !!o.PUSH;
    w.alarm = !!o.ALARM;

    // the rod: air pushes it out, a spring brings it back
    if (o.PUSH) w.rod = Math.min(ext.air ? 1 : STALL_AT, w.rod + EXTEND * dt);
    else w.rod = Math.max(0, w.rod - RETRACT * dt);

    // halfway out, the rod sweeps whatever box is in front of it into the bin
    if (w.rod >= 0.5) {
      const hit = w.boxes.find((b) => Math.abs(b.x - PUSH_X) < ZONE);
      if (hit) {
        w.boxes = w.boxes.filter((b) => b !== hit);
        if (!hit.tall) return 'wrongBox';
        w.binTall++;
      }
    }

    if (o.BELT) {
      // a box running into the rod while it sticks out
      if (w.rod > 0.15 && w.boxes.some((b) => b.x < PUSH_X && b.x + BELT_SPEED * dt > PUSH_X - ZONE)) return 'jam';
      for (const b of w.boxes) b.x += BELT_SPEED * dt;
    }
    for (const b of w.boxes) if (b.tall && b.x > PUSH_X + ZONE + 0.02) return 'missed';
    const before = w.boxes.length;
    w.boxes = w.boxes.filter((b) => b.x < 1.05);
    w.done += before - w.boxes.length;

    // an alarm with nothing wrong
    const stuck = !!o.PUSH && !ext.air && w.rod >= STALL_AT;
    w.stuckFor = stuck ? w.stuckFor + dt : 0;
    if (o.ALARM && !sc.expect.stall) return 'falseAlarm';
    if (stuck && w.stuckFor > WATCHDOG && !o.ALARM) return 'noAlarm';
    return null;
  },
  end(w, o, sc) {
    if (sc.expect.stall) return o.ALARM ? null : 'noAlarm';
    // every box should have been dealt with by now
    return w.boxes.some((b) => b.x > -0.2) ? 'idle' : null;
  },
  view: (w, ext) => ({
    boxes: w.boxes.map((b) => ({ ...b })), rod: w.rod, binTall: w.binTall,
    belt: w.belt, push: w.push, alarm: w.alarm, air: ext.air,
  }),
};

const T = true, S = false;
function sc(id: string, kinds: boolean[], o: { duration: number; airOffAt?: number; stall?: boolean }): SortScenario {
  return {
    id,
    start: kinds.map((tall, i) => ({ x: 0.1 - i * 0.45, tall })),
    duration: o.duration,
    expect: { stall: !!o.stall },
    ext: (t) => ({ air: o.airOffAt == null || t < o.airOffAt }),
  };
}

// a box starts at 0.1 and needs 2.4 s to reach the pusher; each next one is 1.8 s behind
export const SORT_SCENARIOS = {
  tallOnly: sc('tallOnly', [T, T, T], { duration: 9.5 }),
  mixed: sc('mixed', [T, S, S, T, S, T], { duration: 15 }),
  shortFirst: sc('shortFirst', [S, T, T, S], { duration: 13 }),
  stall: sc('stall', [T, T], { duration: 8, airOffAt: 3.5, stall: true }),
};
