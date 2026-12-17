// All UI state lives in signals. Components read them; the game code
// writes them. The simulator itself stays pure.
import { computed, effect, signal } from '@preact/signals';
import type { Contact, Program, Signals } from './sim/ladder';
import type { Frame } from './sim/machine';
import { LEVELS, levelById, type LevelId } from './sim/levels';

export interface LevelSave {
  goal: number;
  /** highest goal you can open */
  unlocked: number;
  program: Program;
  stars: number[];
  /** fails on the current goal, to open the hint after a few */
  fails: number;
}

export type Speed = 1 | 2 | 4;
export interface Settings { speed: Speed; sound: boolean; haptics: boolean }

export interface Save {
  v: 2;
  current: LevelId;
  /** index of the highest level you can open */
  unlockedLevel: number;
  /** levels you have opened at least once, for "new blocks" notes */
  seen: LevelId[];
  levels: Record<LevelId, LevelSave>;
  /** collected failures, as "level:code" */
  disasters: string[];
  achievements: string[];
  settings: Settings;
}

const KEY = 'rung.save.v2';
const OLD_KEY = 'rung.garage.v1';

export const freshLevel = (id: LevelId): LevelSave => ({
  goal: 0, unlocked: 0, program: structuredClone(levelById(id).start), stars: [], fails: 0,
});

export const freshSave = (): Save => ({
  v: 2,
  current: 'garage',
  unlockedLevel: 0,
  seen: [],
  levels: Object.fromEntries(LEVELS.map((l) => [l.id, freshLevel(l.id)])) as Record<LevelId, LevelSave>,
  disasters: [],
  achievements: [],
  settings: { speed: 1, sound: true, haptics: true },
});

/** The first version stored only the garage, with contacts as {sig, nc}. */
function migrateV1(old: any): Save {
  const s = freshSave();
  const contact = (c: any): Contact => ({ sig: c.sig, kind: c.nc ? 'nc' : 'no' });
  s.levels.garage = {
    goal: old.goal ?? 0,
    unlocked: old.unlocked ?? 0,
    stars: old.stars ?? [],
    fails: 0,
    program: (old.program ?? []).map((r: any) => ({
      coil: { kind: 'out', target: r.coil },
      rows: r.rows.map((row: any[]) => row.map(contact)),
      series: r.series.map(contact),
    })),
  };
  s.seen = ['garage'];
  return s;
}

function load(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s?.v === 2) {
        const f = freshSave();
        return { ...f, ...s, levels: { ...f.levels, ...s.levels }, settings: { ...f.settings, ...s.settings } };
      }
    }
    const old = localStorage.getItem(OLD_KEY);
    if (old) return migrateV1(JSON.parse(old));
  } catch { /* damaged save: start over */ }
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

export const level = computed(() => levelById(save.value.current));
export const levelSave = computed(() => save.value.levels[save.value.current]);
export const goal = computed(() => level.value.goals[levelSave.value.goal]);

export function updateLevel(fn: (l: LevelSave) => void) {
  updateSave((s) => fn(s.levels[s.current]));
}

// ---------- screens ----------
export type Screen = 'menu' | 'levels' | 'manual' | 'settings' | 'game';
export const screen = signal<Screen>('menu');
export type ManualTab = 'blocks' | 'machines' | 'disasters' | 'achievements';
export const manualTab = signal<ManualTab>('blocks');

// ---------- game ----------
export type Mode = 'edit' | 'run' | 'drive';
export const mode = signal<Mode>('edit');

/** what the machine shows right now */
export const frame = signal<Frame | null>(null);
/** what the ladder highlights; only set when something changes, null while editing */
export interface Live { sig: Signals; prev: Signals; acc: Record<string, number>; count: Record<string, number> }
export const live = signal<Live | null>(null);
export const failKind = signal<string | null>(null);

export interface Caption { label: string; text: string }
export const caption = signal<Caption | null>(null);

export type ResultState =
  | { kind: 'fail'; fail: string; test: number; of: number; hintOpen: boolean; newDisaster: boolean }
  | { kind: 'pass'; stars: number; contacts: number; lastGoal: boolean; lastLevel: boolean; line: string };
export const result = signal<ResultState | null>(null);

/** buttons the player holds or toggles in test drive */
export const driveInput = signal<Record<string, boolean>>({});
export const driveResets = signal(0);

// ---------- toasts ----------
export interface Toast { id: number; title: string; text: string; icon: 'trophy' | 'unlock' | 'skull' | 'link' }
export const toasts = signal<Toast[]>([]);
let toastId = 0;
/** Toasts show one at a time, so on a phone they never stack over the goal. */
export function toast(t: Omit<Toast, 'id'>) {
  toasts.value = [...toasts.peek(), { ...t, id: ++toastId }];
  if (toasts.peek().length === 1) showNext();
}
function showNext() {
  const first = toasts.peek()[0];
  if (!first) return;
  setTimeout(() => {
    toasts.value = toasts.peek().filter((x) => x.id !== first.id);
    showNext();
  }, 2600);
}

/** a yes/no question in a small dialog */
export interface Confirm { text: string; yes: string; danger?: boolean; onYes(): void }
export const confirmAsk = signal<Confirm | null>(null);
