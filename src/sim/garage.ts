// Garage door: door physics, sensors and the test scenarios.
import { lerp, pressed, between, type Machine, type Scenario } from './machine';

export const DOOR_SPEED = 0.4; // full travel 2.5 s
export const STRAIN_LIMIT = 0.3;
// Car geometry in door-opening heights; the door plane is x = 0, carX is the front bumper.
export const CAR_LEN = 1.3;
export const CAR_ROOF = 0.55;
export const CAR_OUT = -1.7;
export const CAR_PARKED = 0.65;
export const CAR_DRIVE_TIME = 1.0;

export const carUnderDoor = (x: number) => x > 0 && x - CAR_LEN < 0;

interface W { pos: number; carX: number; strainTop: number; strainBot: number; moved: boolean; start: number }
export interface GarageExt { btn: boolean; carX: number }
type End = 'open' | 'closed' | 'limit';
export type GarageScenario = Scenario<GarageExt, { pos: number }, End>;

export const garage: Machine<W, GarageExt, { pos: number }, End> = {
  id: 'garage',
  drive: {
    controls: [{ id: 'BTN', kind: 'hold' }, { id: 'CAR', kind: 'toggle' }],
    scenario: { id: 'drive', start: { pos: 0 }, ext: () => ({ btn: false, carX: CAR_OUT }), duration: Infinity, expect: 'limit' },
    makeExt() {
      let carX = CAR_OUT;
      const speed = (CAR_PARKED - CAR_OUT) / CAR_DRIVE_TIME;
      return (c, dt) => {
        const target = c.CAR ? CAR_PARKED : CAR_OUT;
        carX += Math.sign(target - carX) * Math.min(Math.abs(target - carX), speed * dt);
        return { btn: !!c.BTN, carX };
      };
    },
  },
  inputs: ['BTN', 'TOP', 'BOT', 'CAR'],
  outputs: ['UP', 'DOWN'],
  init: (sc) => ({ pos: sc.start.pos, carX: sc.ext(0).carX, strainTop: 0, strainBot: 0, moved: false, start: sc.start.pos }),
  sense: (w, ext) => ({ BTN: ext.btn, TOP: w.pos >= 1, BOT: w.pos <= 0, CAR: carUnderDoor(ext.carX) }),
  act(w, o, ext, dt) {
    w.carX = ext.carX;
    if (o.UP && o.DOWN) return 'both';
    const before = w.pos;
    if (o.UP) w.pos = Math.min(1, w.pos + DOOR_SPEED * dt);
    if (o.DOWN) w.pos = Math.max(0, w.pos - DOOR_SPEED * dt);
    if (w.pos !== before) w.moved = true;
    w.strainTop = o.UP && w.pos >= 1 ? w.strainTop + dt : 0;
    w.strainBot = o.DOWN && w.pos <= 0 ? w.strainBot + dt : 0;
    if (w.strainTop > STRAIN_LIMIT) return 'overTop';
    if (w.strainBot > STRAIN_LIMIT) return 'overBottom';
    if (carUnderDoor(w.carX) && w.pos < CAR_ROOF) return 'carHit';
    return null;
  },
  end(w, o, sc) {
    const atLimit = w.pos >= 1 || w.pos <= 0;
    const ok = !o.UP && !o.DOWN &&
      (sc.expect === 'open' ? w.pos >= 1 : sc.expect === 'closed' ? w.pos <= 0 : atLimit);
    if (ok) return null;
    return !w.moved ? 'noMove' : !atLimit ? 'stalled' : 'wrongEnd';
  },
  view: (w) => ({ pos: w.pos, carX: w.carX }),
};

function carAt(t: number, parked: boolean, arrive?: number, leave?: number) {
  let x = parked ? CAR_PARKED : CAR_OUT;
  if (arrive !== undefined && t >= arrive) x = lerp(CAR_OUT, CAR_PARKED, (t - arrive) / CAR_DRIVE_TIME);
  if (leave !== undefined && t >= leave) x = lerp(CAR_PARKED, CAR_OUT, (t - leave) / CAR_DRIVE_TIME);
  return x;
}

function sc(id: string, o: {
  pos: number; presses?: number[]; hold?: [number, number]; parked?: boolean; arrive?: number; leave?: number;
  duration: number; end: End;
}): GarageScenario {
  return {
    id,
    start: { pos: o.pos },
    duration: o.duration,
    expect: o.end,
    ext: (t) => ({
      btn: pressed(t, o.presses ?? []) || (!!o.hold && between(t, o.hold[0], o.hold[1])),
      carX: carAt(t, !!o.parked, o.arrive, o.leave),
    }),
  };
}

export const GARAGE_SCENARIOS = {
  // the first goal ever: hold the button the whole way, no memory needed
  holdOpen: sc('holdOpen', { pos: 0, hold: [0.4, 3.0], duration: 4, end: 'open' }),
  open: sc('open', { pos: 0, presses: [0.4], duration: 4.2, end: 'open' }),
  close: sc('close', { pos: 1, presses: [0.4], duration: 4.2, end: 'closed' }),
  roundTrip: sc('roundTrip', { pos: 0, presses: [0.4, 3.8], duration: 7.4, end: 'closed' }),
  midOpen: sc('midOpen', { pos: 0, presses: [0.4, 1.4], duration: 7, end: 'limit' }),
  midClose: sc('midClose', { pos: 1, presses: [0.4, 1.4], duration: 7, end: 'limit' }),
  held: sc('held', { pos: 0, hold: [0.4, 4.4], duration: 8, end: 'limit' }),
  carParked: sc('carParked', { pos: 1, parked: true, presses: [0.4], duration: 3.5, end: 'open' }),
  carPullsIn: sc('carPullsIn', { pos: 1, presses: [0.3, 5], arrive: 0.1, leave: 3.6, duration: 8.5, end: 'limit' }),
};
