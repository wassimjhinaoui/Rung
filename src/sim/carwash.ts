// Car wash: a car drives into the bay, the driver pays, and the arch runs
// soap, then rinse, then the blower. The CAR eye sees a car in the bay, but
// spray hitting it can make it drop out for a moment.
// Grading compares each output with the wash timetable while the car is in
// the bay; with the bay empty, anything left running counts after a second.
import { lerp, pressed, type Machine, type Scenario } from './machine';

export const SOAP_TIME = 3;
export const RINSE_TIME = 3;
export const DRY_TIME = 4;
/** how long an output may disagree with the timetable */
export const SLACK = 0.3;
/** how long the arch may keep running at an empty bay */
export const EMPTY_SLACK = 1.2;
// Car position in bay widths: 0 is parked under the arch.
export const CAR_OUT = -1.6;
export const CAR_GONE = 1.8;
export const CAR_DRIVE = 1.2;
export const inBay = (x: number) => Math.abs(x) < 0.25;

export interface WashExt { btn: boolean; carX: number; splash: boolean }
export interface WashExpect {
  /** false in test drive: only the empty-bay rule applies */
  check: boolean;
  /** when the driver pays with the car in the bay; null = never */
  press: number | null;
  dry: boolean;
}
export type WashScenario = Scenario<WashExt, null, WashExpect>;

type Out = 'SOAP' | 'RINSE' | 'DRY';
interface W { carX: number; bad: Record<Out, number>; empty: number; foam: number; wet: number; splashed: boolean; t: number }

/** the timetable: what each output should be doing at time t */
export function wanted(e: WashExpect, t: number): Record<Out, boolean> {
  const p = e.press;
  if (p === null) return { SOAP: false, RINSE: false, DRY: false };
  const rinse = p + SOAP_TIME, dry = rinse + RINSE_TIME;
  return {
    SOAP: t >= p && t < rinse,
    RINSE: t >= rinse && t < dry,
    DRY: e.dry && t >= dry && t < dry + DRY_TIME,
  };
}

const CODES: Record<Out, [missing: string, extra: string]> = {
  SOAP: ['noSoap', 'soapLong'],
  RINSE: ['noRinse', 'rinseLong'],
  DRY: ['wet', 'dryLong'],
};

export const carwash: Machine<W, WashExt, null, WashExpect> = {
  id: 'carwash',
  drive: {
    controls: [{ id: 'BTN', kind: 'hold' }, { id: 'CAR', kind: 'toggle' }],
    scenario: { id: 'drive', start: null, ext: () => ({ btn: false, carX: CAR_OUT, splash: false }), duration: Infinity, expect: { check: false, press: null, dry: true } },
    makeExt() {
      let carX = CAR_OUT;
      const speed = -CAR_OUT / CAR_DRIVE;
      return (c, dt) => {
        // a washed car drives out the far side; the next one waits at the entrance
        const target = c.CAR ? 0 : carX > -0.01 ? CAR_GONE : CAR_OUT;
        carX += Math.sign(target - carX) * Math.min(Math.abs(target - carX), speed * dt);
        if (carX >= CAR_GONE) carX = CAR_OUT;
        return { btn: !!c.BTN, carX, splash: false };
      };
    },
  },
  inputs: ['BTN', 'CAR'],
  outputs: ['SOAP', 'RINSE', 'DRY'],
  init: (sc) => ({ carX: sc.ext(0).carX, bad: { SOAP: 0, RINSE: 0, DRY: 0 }, empty: 0, foam: 0, wet: 0, splashed: false, t: 0 }),
  sense: (_w, ext) => ({ BTN: ext.btn, CAR: inBay(ext.carX) && !ext.splash }),
  act(w, o, ext, dt, sc) {
    w.t += dt;
    w.carX = ext.carX;
    if (ext.splash) w.splashed = true;
    const car = inBay(w.carX);

    // what the car looks like, for the scene
    if (car && o.SOAP) w.foam = Math.min(1, w.foam + dt / 1.5);
    if (car && o.RINSE) { w.foam = Math.max(0, w.foam - dt / 1.2); w.wet = Math.min(1, w.wet + dt); }
    if (car && o.DRY) w.wet = Math.max(0, w.wet - dt / 3);

    // nothing may keep spraying or blowing at an empty bay
    w.empty = !car && (o.SOAP || o.RINSE || o.DRY) ? w.empty + dt : 0;
    if (w.empty > EMPTY_SLACK) return 'emptyBay';

    if (!sc.expect.check || !car) { w.bad = { SOAP: 0, RINSE: 0, DRY: 0 }; return null; }
    const want = wanted(sc.expect, w.t);
    for (const k of ['SOAP', 'RINSE', 'DRY'] as Out[]) {
      if (k === 'DRY' && !sc.expect.dry) continue;
      w.bad[k] = !!o[k] !== want[k] ? w.bad[k] + dt : 0;
      if (w.bad[k] > SLACK) return w.splashed ? 'flicker' : CODES[k][want[k] ? 0 : 1];
    }
    return null;
  },
  end: () => null,
  view: (w, ext) => ({ carX: w.carX, foam: w.foam, wet: w.wet, splash: ext.splash }),
};

function carAt(t: number, arrive: number, leave?: number) {
  let x = t < arrive ? CAR_OUT : lerp(CAR_OUT, 0, (t - arrive) / CAR_DRIVE);
  if (leave !== undefined && t >= leave) x = lerp(0, CAR_GONE, (t - leave) / CAR_DRIVE);
  return x;
}

function sc(id: string, o: {
  arrive: number; press: number; carThere: boolean; leave?: number; dry: boolean; splash?: [number, number][]; duration: number;
}): WashScenario {
  return {
    id,
    start: null,
    duration: o.duration,
    expect: { check: true, press: o.carThere ? o.press : null, dry: o.dry },
    ext: (t) => ({
      btn: pressed(t, [o.press]),
      carX: carAt(t, o.arrive, o.leave),
      splash: (o.splash ?? []).some(([a, len]) => t >= a && t < a + len),
    }),
  };
}

const P = 1.6; // the car is parked by 1.2 s; the driver pays a moment later

export const WASH_SCENARIOS = {
  wash: sc('wash', { arrive: 0, press: P, carThere: true, dry: false, duration: P + 7 }),
  washDry: sc('washDry', { arrive: 0, press: P, carThere: true, dry: true, duration: P + 11 }),
  // pays before driving in: nothing may run, not even once the car arrives
  noCar: sc('noCar', { arrive: 1.5, press: 0.5, carThere: false, dry: true, duration: 6 }),
  // drives off halfway through the rinse
  driveOff: sc('driveOff', { arrive: 0, press: P, carThere: true, leave: P + 4, dry: true, duration: P + 8 }),
  // spray hits the eye: CAR drops out for a split second, four times
  splash: sc('splash', {
    arrive: 0, press: P, carThere: true, dry: true, duration: P + 11,
    splash: [[P + 0.9, 0.2], [P + 2.2, 0.3], [P + 3.6, 0.25], [P + 5.1, 0.35]],
  }),
};
