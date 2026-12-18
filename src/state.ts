// All UI state lives in signals. Components read them; the game code
// writes them. The simulator itself stays pure.
import type { Challenge } from './share';
import { computed, effect, signal } from '@preact/signals';
import { countContacts, type Contact, type Program, type Signals } from './sim/ladder';
import type { Frame } from './sim/machine';
import { LEVELS, levelById, type BlockId, type LevelId } from './sim/levels';
import { bugProgram, fixProgram, type Job } from './sim/jobs';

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
export interface Settings { speed: Speed; sound: boolean; haptics: boolean; stats: boolean }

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
  /** one-off save upgrades already applied */
  migrations: string[];
  /** steps of the first-time guide the player has finished */
  coach: number;
  /** a friend's challenge taken from a link: solve this goal in n contacts or fewer */
  challenge?: Challenge;
  /** free-play ladders, one per machine, kept apart from the level ladders */
  sandbox?: Partial<Record<LevelId, LevelSave>>;
  /** repair shop ladders and stars, by job id */
  repair?: Record<string, LevelSave>;
  /** blocks whose "new block unlocked" card the player has seen */
  seenBlocks?: BlockId[];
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
  settings: { speed: 1, sound: true, haptics: true, stats: true },
  migrations: ['garageHold', 'seenBlocks'],
  coach: 0,
  seenBlocks: [],
});

/** Level 1 gained an easier first goal. Shift old garage progress past it;
 *  anyone who had played level 1 clearly knows how to hold a button. */
function addGarageHold(s: Save) {
  if (s.migrations.includes('garageHold')) return;
  s.migrations.push('garageHold');
  const g = s.levels.garage;
  const played = g.stars.some(Boolean) || g.unlocked > 0 || g.goal > 0;
  if (!played) return;
  g.stars = [3, ...g.stars];
  g.goal += 1;
  g.unlocked += 1;
  s.coach = 99;
}

/** The "new block unlocked" card came later. Players should not get cards for
 *  blocks from goals they have already passed. */
function seedSeenBlocks(s: Save) {
  if (s.migrations.includes('seenBlocks')) return;
  s.migrations.push('seenBlocks');
  const seen = new Set(s.seenBlocks ?? []);
  for (const l of LEVELS) {
    l.goals.forEach((g, i) => { if ((s.levels[l.id]?.stars[i] ?? 0) > 0) g.introduces?.forEach((b) => seen.add(b)); });
  }
  s.seenBlocks = [...seen];
}

/** Levels added after a player finished the game would stay locked, since
 *  unlocking happens when the level before is completed. Unlock the level
 *  after every completed one, whenever a save loads. */
function unlockAfterCompleted(s: Save) {
  LEVELS.forEach((l, i) => {
    const st = s.levels[l.id]?.stars ?? [];
    const done = l.goals.every((_, g) => (st[g] ?? 0) > 0);
    if (done && i + 1 < LEVELS.length) s.unlockedLevel = Math.max(s.unlockedLevel, i + 1);
  });
}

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
        const merged: Save = {
          ...f, ...s, levels: { ...f.levels, ...s.levels }, settings: { ...f.settings, ...s.settings },
          migrations: s.migrations ?? [], coach: s.coach ?? 0,
        };
        addGarageHold(merged);
        seedSeenBlocks(merged);
        unlockAfterCompleted(merged);
        return merged;
      }
    }
    const old = localStorage.getItem(OLD_KEY);
    if (old) { const m = migrateV1(JSON.parse(old)); m.migrations = []; addGarageHold(m); seedSeenBlocks(m); return m; }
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

/** free play: any machine, every block, no goals or tests */
export const sandbox = signal(false);
const SANDBOX_SIGNALS = { relays: ['M1', 'M2', 'M3', 'M4'], timers: ['T1', 'T2', 'T3', 'T4'], counters: ['C1', 'C2'] };
const sandboxFresh = freshLevel;

/** repair shop: a machine with someone else's buggy ladder to fix */
export const job = signal<Job | null>(null);
export const freshJob = (j: Job): LevelSave => ({ ...freshLevel(j.level), program: bugProgram(j) });
export const jobPar = (j: Job) => countContacts(fixProgram(j));

export const level = computed(() => {
  const l = levelById(save.value.current);
  return sandbox.value ? { ...l, ...SANDBOX_SIGNALS } : l;
});
export const levelSave = computed(() => {
  const j = job.value;
  if (j) return save.value.repair?.[j.id] ?? freshJob(j);
  return sandbox.value
    ? save.value.sandbox?.[save.value.current] ?? sandboxFresh(save.value.current)
    : save.value.levels[save.value.current];
});
export const goal = computed(() => {
  const j = job.value;
  // a job uses one goal's tests, with the fix's contact count as par and nothing new to announce
  if (j) return { ...level.value.goals[j.goal], par: jobPar(j), introduces: undefined };
  return level.value.goals[sandbox.value ? 0 : levelSave.value.goal];
});

export function updateLevel(fn: (l: LevelSave) => void) {
  updateSave((s) => {
    const j = job.peek();
    if (j) { s.repair ??= {}; return fn((s.repair[j.id] ??= freshJob(j))); }
    if (!sandbox.peek()) return fn(s.levels[s.current]);
    s.sandbox ??= {};
    fn((s.sandbox[s.current] ??= sandboxFresh(s.current)));
  });
}

// ---------- screens ----------
export type Screen = 'menu' | 'levels' | 'manual' | 'settings' | 'game' | 'sandbox' | 'repair';
export const screen = signal<Screen>('menu');
export type ManualTab = 'blocks' | 'machines' | 'disasters' | 'achievements';
export const manualTab = signal<ManualTab>('blocks');

// ---------- game ----------
export type Mode = 'edit' | 'run' | 'drive';
export const mode = signal<Mode>('edit');

/** what the machine shows right now */
export const frame = signal<Frame | null>(null);
/** what the ladder highlights; only set when something changes, null while editing */
export interface Live { sig: Signals; prev: Signals; acc: Record<string, number>; count: Record<string, number>; num?: Record<string, number> }
export const live = signal<Live | null>(null);
export const failKind = signal<string | null>(null);

export interface Caption { label: string; text: string }
export const caption = signal<Caption | null>(null);
/** which test of the goal is playing, -1 when none */
export const runIndex = signal(-1);

/** earlier versions of each level's ladder, newest last; lives for the session */
export const undoStack = signal<Record<string, Program[]>>({});
/** undo history is kept per ladder: each level, and each machine's sandbox */
export const undoKey = () => (job.value ? `job:${job.value.id}` : (sandbox.value ? 'sandbox:' : '') + save.value.current);
const UNDO_MAX = 40;

/** remember the ladder as it is now, before a change */
export function rememberLadder() {
  const id = undoKey();
  const now = JSON.parse(JSON.stringify(levelSave.peek().program)) as Program;
  const list = [...(undoStack.peek()[id] ?? []), now].slice(-UNDO_MAX);
  undoStack.value = { ...undoStack.peek(), [id]: list };
}

export function undoLadder() {
  const id = undoKey();
  const list = undoStack.peek()[id] ?? [];
  if (!list.length) return;
  const prev = list[list.length - 1];
  undoStack.value = { ...undoStack.peek(), [id]: list.slice(0, -1) };
  updateLevel((l) => { l.program = prev; });
}

export type ResultState =
  | { kind: 'fail'; fail: string; test: number; of: number; hintOpen: boolean; newDisaster: boolean; empty: boolean }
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
