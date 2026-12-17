// All UI state lives in signals. Components read them; the runner and
// the editor actions write them. The simulator itself stays pure.
import { effect, signal } from '@preact/signals';
import type { Program, Signals } from './sim/ladder';
import type { Fail, Frame } from './sim/garage';

export interface Save {
  goal: number;
  unlocked: number;
  program: Program;
  stars: number[];
  failsOnGoal: number;
}

const KEY = 'rung.garage.v1';

export const freshSave = (): Save => ({
  goal: 0,
  unlocked: 0,
  program: [
    { coil: 'UP', rows: [[]], series: [] },
    { coil: 'DOWN', rows: [[]], series: [] },
  ],
  stars: [],
  failsOnGoal: 0,
});

function load(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (s && Array.isArray(s.program)) return { ...freshSave(), ...s };
  } catch { /* first visit */ }
  return freshSave();
}

export const save = signal<Save>(load());
effect(() => localStorage.setItem(KEY, JSON.stringify(save.value)));

/** Change the save immutably, so every reader updates. */
export function updateSave(fn: (s: Save) => void) {
  const next = structuredClone(save.peek());
  fn(next);
  save.value = next;
}

export type Mode = 'edit' | 'run' | 'drive';
export const mode = signal<Mode>('edit');

/** what the machine shows right now */
export const frame = signal<Frame | null>(null);
/** signal values for ladder highlights; only set when they change, null while editing */
export const liveSig = signal<Signals | null>(null);
export const failKind = signal<Fail | null>(null);

export interface Caption { label: string; text: string }
export const caption = signal<Caption | null>(null);

export type ResultState =
  | { kind: 'fail'; fail: Fail; test: number; of: number; hintOpen: boolean }
  | { kind: 'pass'; stars: number; contacts: number; last: boolean };
export const result = signal<ResultState | null>(null);

export interface DriveInput { held: boolean; carIn: boolean; resetCount: number }
export const driveInput = signal<DriveInput>({ held: false, carIn: false, resetCount: 0 });
