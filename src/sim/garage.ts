// Garage door machine: physics, test scenarios and the grader. Pure, no DOM.
import { emptySignals, scan, type Program, type Signals } from './ladder';

export const DT = 1 / 60;
/** door travel per second (0 = closed, 1 = open): full travel takes 2.5 s */
export const DOOR_SPEED = 0.4;
/** how long the motor may push against an end stop before something breaks */
export const STRAIN_LIMIT = 0.3;
export const PRESS_LEN = 0.25;

// Car geometry, in door-opening heights. The door plane is at x = 0.
// carX is the car's front bumper; the car points right, into the garage.
export const CAR_LEN = 1.3;
export const CAR_ROOF = 0.55;
export const CAR_OUT = -1.7;
export const CAR_PARKED = 0.65;
export const CAR_DRIVE_TIME = 1.0;

export type Fail = 'both' | 'overTop' | 'overBottom' | 'carHit' | 'noMove' | 'stalled' | 'wrongEnd';

export interface World {
  t: number;
  pos: number;
  carX: number;
  strainTop: number;
  strainBot: number;
  sig: Signals;
}

export interface Frame {
  t: number;
  pos: number;
  carX: number;
  sig: Signals;
}

export function carUnderDoor(carX: number): boolean {
  return carX > 0 && carX - CAR_LEN < 0;
}

/** Sensor values come from the world; the remote button comes from outside. */
export function readInputs(w: World, btn: boolean): Signals {
  return {
    ...w.sig,
    BTN: btn,
    TOP: w.pos >= 1,
    BOT: w.pos <= 0,
    CAR: carUnderDoor(w.carX),
  };
}

export function newWorld(pos: number, carX: number): World {
  const w: World = { t: 0, pos, carX, strainTop: 0, strainBot: 0, sig: emptySignals() };
  w.sig = readInputs(w, false);
  return w;
}

/**
 * Advance one tick: scan the program, move the motor, check for damage.
 * Returns a failure if something broke this tick.
 */
export function step(w: World, p: Program, btn: boolean, carX: number): Fail | null {
  w.carX = carX;
  w.sig = scan(p, readInputs(w, btn));
  const { UP, DOWN } = w.sig;
  w.t += DT;
  if (UP && DOWN) return 'both';
  if (UP) w.pos = Math.min(1, w.pos + DOOR_SPEED * DT);
  if (DOWN) w.pos = Math.max(0, w.pos - DOOR_SPEED * DT);
  w.strainTop = UP && w.pos >= 1 ? w.strainTop + DT : 0;
  w.strainBot = DOWN && w.pos <= 0 ? w.strainBot + DT : 0;
  if (w.strainTop > STRAIN_LIMIT) return 'overTop';
  if (w.strainBot > STRAIN_LIMIT) return 'overBottom';
  if (carUnderDoor(w.carX) && w.pos < CAR_ROOF) return 'carHit';
  return null;
}

export type End = 'open' | 'closed' | 'limit';

export interface Scenario {
  id: string;
  title: string;
  start: { pos: number; car: 'none' | 'parked' };
  /** times the remote button is pressed (each press lasts PRESS_LEN) */
  presses: number[];
  /** a press held for a long time: [start, end] */
  hold?: [number, number];
  car?: { arrive?: number; leave?: number };
  duration: number;
  /** where the door must be at the end, stopped */
  end: End;
}

function lerp(a: number, b: number, k: number) {
  return a + (b - a) * Math.max(0, Math.min(1, k));
}

export function carAt(sc: Scenario, t: number): number {
  let x = sc.start.car === 'parked' ? CAR_PARKED : CAR_OUT;
  const { arrive, leave } = sc.car ?? {};
  if (arrive !== undefined && t >= arrive) x = lerp(CAR_OUT, CAR_PARKED, (t - arrive) / CAR_DRIVE_TIME);
  if (leave !== undefined && t >= leave) x = lerp(CAR_PARKED, CAR_OUT, (t - leave) / CAR_DRIVE_TIME);
  return x;
}

export function buttonAt(sc: Scenario, t: number): boolean {
  if (sc.hold && t >= sc.hold[0] && t < sc.hold[1]) return true;
  return sc.presses.some((p) => t >= p && t < p + PRESS_LEN);
}

export interface Result {
  scenario: Scenario;
  frames: Frame[];
  fail: Fail | null;
  /** time of failure, if any */
  failAt?: number;
}

/**
 * Which recorded frame to show after `elapsedMs` of playback. Clamped at both
 * ends: requestAnimationFrame can report a time slightly before playback began.
 */
export function frameIndex(elapsedMs: number, count: number): number {
  return Math.max(0, Math.min(count - 1, Math.floor(elapsedMs / 1000 / DT)));
}

export function runScenario(p: Program, sc: Scenario): Result {
  const w = newWorld(sc.start.pos, carAt(sc, 0));
  const frames: Frame[] = [{ t: 0, pos: w.pos, carX: w.carX, sig: w.sig }];
  let moved = false;
  const steps = Math.round(sc.duration / DT);
  for (let i = 0; i < steps; i++) {
    const t = w.t;
    const before = w.pos;
    const fail = step(w, p, buttonAt(sc, t), carAt(sc, t));
    if (w.pos !== before) moved = true;
    frames.push({ t: w.t, pos: w.pos, carX: w.carX, sig: w.sig });
    if (fail) return { scenario: sc, frames, fail, failAt: w.t };
  }
  const { UP, DOWN } = w.sig;
  const atLimit = w.pos >= 1 || w.pos <= 0;
  const ok =
    !UP && !DOWN &&
    (sc.end === 'open' ? w.pos >= 1 : sc.end === 'closed' ? w.pos <= 0 : atLimit);
  let fail: Fail | null = null;
  if (!ok) fail = !moved ? 'noMove' : !atLimit ? 'stalled' : 'wrongEnd';
  return { scenario: sc, frames, fail, failAt: fail ? w.t : undefined };
}
