// What every machine provides, and the generic scenario runner / grader.
import { newPlc, scan, type Nums, type Plc, type Program, type SignalId, type Signals } from './ladder';

export const DT = 1 / 60;

export interface Scenario<Ext = any, Start = any, Expect = any> {
  id: string;
  start: Start;
  /** outside world at time t: buttons pressed, cars arriving, people walking */
  ext(t: number): Ext;
  duration: number;
  /** what must be true at the end, machine specific */
  expect: Expect;
}

/** A button the player works by hand in test drive. */
export interface DriveControl { id: string; kind: 'hold' | 'toggle' }

export interface DriveSpec<Ext = any, Start = any, Expect = any> {
  controls: DriveControl[];
  scenario: Scenario<Ext, Start, Expect>;
  /** builds the outside world from the player's buttons; may keep its own state */
  makeExt(): (c: Record<string, boolean>, dt: number) => Ext;
}

export interface Machine<W = any, Ext = any, Start = any, Expect = any> {
  id: string;
  drive: DriveSpec<Ext, Start, Expect>;
  inputs: SignalId[];
  outputs: SignalId[];
  init(sc: Scenario<Ext, Start, Expect>): W;
  /** input signal values the PLC sees */
  sense(w: W, ext: Ext): Signals;
  /** analog inputs, for machines with compare blocks: id, range and unit for the editor */
  analog?: { id: SignalId; min: number; max: number; step: number; unit: string }[];
  /** analog input values the PLC sees */
  senseNum?(w: W, ext: Ext): Nums;
  /** move the world one tick with the PLC outputs; return a failure code if something broke */
  act(w: W, out: Signals, ext: Ext, dt: number, sc: Scenario<Ext, Start, Expect>): string | null;
  /** final check once the scenario time is up */
  end(w: W, out: Signals, sc: Scenario<Ext, Start, Expect>): string | null;
  /** a plain copy of what the scene needs to draw */
  view(w: W, ext: Ext): unknown;
}

export interface Frame {
  t: number;
  view: any;
  sig: Signals;
  prev: Signals;
  acc: Record<string, number>;
  count: Record<string, number>;
  num: Nums;
}

export interface Result {
  scenario: Scenario;
  frames: Frame[];
  fail: string | null;
  failAt?: number;
}

const snap = (t: number, view: unknown, p: Plc): Frame =>
  ({ t, view, sig: p.sig, prev: p.prev, acc: p.acc, count: p.count, num: p.num });

export function runScenario(m: Machine, program: Program, sc: Scenario, signals: SignalId[]): Result {
  const w = m.init(sc);
  let plc = newPlc(signals);
  const ext0 = sc.ext(0);
  plc = { ...plc, sig: { ...plc.sig, ...m.sense(w, ext0) }, num: m.senseNum?.(w, ext0) ?? {} };
  const frames: Frame[] = [snap(0, m.view(w, ext0), plc)];
  const steps = Math.round(sc.duration / DT);
  for (let i = 0; i < steps; i++) {
    const t = i * DT;
    const ext = sc.ext(t);
    plc = scan(program, plc, m.sense(w, ext), DT, m.senseNum?.(w, ext) ?? {});
    const fail = m.act(w, plc.sig, ext, DT, sc);
    frames.push(snap(t + DT, m.view(w, ext), plc));
    if (fail) return { scenario: sc, frames, fail, failAt: t + DT };
  }
  const fail = m.end(w, plc.sig, sc);
  return { scenario: sc, frames, fail, failAt: fail ? sc.duration : undefined };
}

/**
 * Which recorded frame to show after `elapsedMs` of playback. Clamped at both
 * ends: requestAnimationFrame can report a time slightly before playback began.
 */
export function frameIndex(elapsedMs: number, count: number): number {
  return Math.max(0, Math.min(count - 1, Math.floor(elapsedMs / 1000 / DT)));
}

// ---------- helpers for writing scenarios ----------
export const PRESS = 0.25;

/** true while any press is held: presses at given times, each PRESS long */
export const pressed = (t: number, times: number[], len = PRESS) => times.some((p) => t >= p && t < p + len);
export const between = (t: number, a: number, b: number) => t >= a && t < b;
export const lerp = (a: number, b: number, k: number) => a + (b - a) * Math.max(0, Math.min(1, k));
