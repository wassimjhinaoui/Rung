// Plays test scenarios, runs test drive, and hands out progress.
// Writes signals only; the scene and ladder react to them.
import { batch } from '@preact/signals';
import { countContacts, newPlc, scan, type Program } from './sim/ladder';
import { DT, runScenario, type Frame, type Result } from './sim/machine';
import { DISASTERS, LEVELS, levelIndex, signalsFor, stars, type LevelId } from './sim/levels';
import {
  caption, rememberLadder, runIndex, driveInput, driveResets, failKind, frame, freshLevel, goal, level, levelSave, live, mode, result, save,
  sandbox, screen, toast, updateLevel, updateSave, type Live, job, freshJob,
} from './state';
import { JOBS, type Job } from './sim/jobs';
import { dict, t } from './i18n';
import { play as sfx } from './feedback';
import { goalOpened, ran, track } from './stats';
import { encodeChallenge, type Challenge } from './share';

// ---------- what the ladder and scene show ----------
const round = (r: Record<string, number>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.floor(v * 10) / 10]));
const same = (a: Record<string, unknown>, b: Record<string, unknown>) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

/** Show a frame. The ladder only re-renders when a signal, timer tenth or count changes. */
function show(f: Frame, isLive = true) {
  batch(() => {
    frame.value = f;
    if (!isLive) { if (live.peek()) live.value = null; return; }
    const next: Live = { sig: f.sig, prev: f.prev, acc: round(f.acc), count: f.count, num: round(f.num ?? {}) };
    const cur = live.peek();
    // a relay click whenever one of the machine's outputs switches
    if (cur && level.peek().machine.outputs.some((o) => !!cur.sig[o] !== !!next.sig[o])) sfx('relay');
    if (!cur || !same(cur.sig, next.sig) || !same(cur.prev, next.prev) || !same(cur.acc, next.acc) || !same(cur.count, next.count) || !same(cur.num ?? {}, next.num ?? {})) {
      live.value = next;
    }
  });
}

export function resetScene() {
  const l = level.peek();
  const sc = goal.peek().scenarios[0];
  const w = l.machine.init(sc);
  const ext = sc.ext(0);
  const plc = newPlc(signalsFor(l).map((s) => s.id));
  show({ t: 0, view: l.machine.view(w, ext), sig: { ...plc.sig, ...l.machine.sense(w, ext) }, prev: {}, acc: {}, count: {}, num: l.machine.senseNum?.(w, ext) ?? {} }, false);
  failKind.value = null;
}

// ---------- achievements ----------
export function award(id: string) {
  if (save.peek().achievements.includes(id)) return;
  updateSave((s) => { s.achievements.push(id); });
  const a = (dict.peek().achievements as Record<string, { name: string; desc: string }>)[id];
  toast({ title: `${t('ui.achievementUnlocked')}: ${a.name}`, text: a.desc, icon: 'trophy' });
  sfx('unlock');
}

const totalDisasters = LEVELS.reduce((n, l) => n + DISASTERS[l.id].length, 0);

// ---------- tests ----------
interface Token { stop: boolean; abort?: () => void }
let token: Token = { stop: false };
const STOPPED = new Error('stopped');
const speed = () => save.peek().settings.speed;

/** Wait, faster at higher speeds, but end at once if the run is stopped. */
const sleep = (ms: number, tk: Token) =>
  new Promise<void>((res, rej) => {
    const id = setTimeout(() => (tk.stop ? rej(STOPPED) : res()), ms / speed());
    tk.abort = () => { clearTimeout(id); rej(STOPPED); };
  });

/** Play recorded frames. Speed can change mid-way, so time is accumulated per tick. */
function playFrames(frames: Frame[], tk: Token) {
  return new Promise<void>((res, rej) => {
    let last = performance.now();
    let elapsed = 0;
    let raf = 0;
    tk.abort = () => { cancelAnimationFrame(raf); rej(STOPPED); };
    const tick = (now: number) => {
      if (tk.stop) return rej(STOPPED);
      elapsed += Math.max(0, now - last) * speed();
      last = now;
      const i = Math.max(0, Math.min(frames.length - 1, Math.floor(elapsed / 1000 / DT)));
      show(frames[i]);
      if (i >= frames.length - 1) res();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
}

export function stopRun() {
  token.stop = true;
  token.abort?.();
}

export function cycleSpeed() {
  const next = ({ 1: 2, 2: 4, 4: 1 } as const)[speed()];
  updateSave((s) => { s.settings.speed = next; });
  if (next === 4 && mode.peek() === 'run') award('speedy');
}

export async function runTests() {
  stopDrive();
  // the first-time guide ends the moment the player presses Run
  if (save.peek().coach < 3) { track('coach', { done: true }); updateSave((s) => { s.coach = 3; }); }
  const l = level.peek();
  const ls = levelSave.peek();
  const g = goal.peek();
  const sigs = signalsFor(l).map((s) => s.id);
  const results: Result[] = g.scenarios.map((sc) => runScenario(l.machine, ls.program, sc, sigs));
  // the outcome is known before playback, so it counts even if they stop watching
  const failed = results.findIndex((r) => r.fail);
  const n = countContacts(ls.program);
  // repair jobs report through their own events, not as level goals
  if (!job.peek()) ran({
    level: l.id, goal: ls.goal, contacts: n, pass: failed < 0,
    fail: failed < 0 ? null : results[failed].fail, test: failed, stars: failed < 0 ? stars(n, g.par) : 0,
  });
  stopRun();
  const tk: Token = (token = { stop: false });
  batch(() => {
    result.value = null;
    failKind.value = null;
    mode.value = 'run';
  });
  award('firstRun');
  sfx('power');
  if (speed() === 4) award('speedy');
  const scen = dict.peek().levels[l.id].scenarios as Record<string, string>;
  try {
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      batch(() => {
        caption.value = { label: t('ui.testOf', { n: i + 1, total: results.length }), text: scen[r.scenario.id] };
        runIndex.value = i;
        failKind.value = null;
        show(r.frames[0]);
      });
      await sleep(900, tk);
      await playFrames(r.frames, tk);
      if (r.fail) {
        failKind.value = r.fail;
        sfx('fail');
        await sleep(1300, tk);
        fail(r.fail, i, results.length);
        return;
      }
      sfx('step');
      await sleep(350, tk);
    }
    pass();
  } catch {
    /* stopped by the player */
  } finally {
    // only clean up if no newer run has started since
    if (token === tk) {
      batch(() => {
        caption.value = null;
        runIndex.value = -1;
        if (mode.peek() === 'run') mode.value = 'edit';
        live.value = null;
      });
      if (tk.stop) resetScene();
    }
  }
}

function collect(code: string): boolean {
  const key = `${save.peek().current}:${code}`;
  if (save.peek().disasters.includes(key)) return false;
  updateSave((s) => { s.disasters.push(key); });
  const n = save.peek().disasters.length;
  if (n >= 5) award('disasters5');
  if (n >= totalDisasters) award('disastersAll');
  return true;
}

function fail(code: string, test: number, of: number) {
  const fails = levelSave.peek().fails + 1;
  updateLevel((x) => { x.fails = fails; });
  const isNew = collect(code);
  award('firstFail');
  const ls = levelSave.peek();
  // beginners see the fix straight away; later the hint waits for a few tries
  const early = save.peek().current === LEVELS[0].id && ls.goal < 2;
  const empty = countContacts(ls.program) === 0;
  result.value = { kind: 'fail', fail: code, test, of, hintOpen: early || fails >= 3, newDisaster: isNew, empty };
}

function pass() {
  const l = level.peek();
  const ls = levelSave.peek();
  const g = goal.peek();
  const n = countContacts(ls.program);
  const st = stars(n, g.par);
  const j = job.peek();
  if (j) {
    updateLevel((x) => { x.stars[0] = Math.max(x.stars[0] ?? 0, st); x.fails = 0; });
    const lines = dict.peek().passLines;
    sfx('pass');
    result.value = { kind: 'pass', stars: st, contacts: n, lastGoal: true, lastLevel: false, line: lines[Math.floor(Math.random() * lines.length)] };
    award('firstPass');
    if (n < g.par) award('lean');
    track('jobDone', { job: j.id, n });
    return;
  }
  const lastGoal = ls.goal === l.goals.length - 1;
  const li = levelIndex(l.id);
  const lastLevel = li === LEVELS.length - 1;
  updateLevel((x) => {
    x.stars[x.goal] = Math.max(x.stars[x.goal] ?? 0, st);
    x.unlocked = Math.max(x.unlocked, Math.min(l.goals.length - 1, x.goal + 1));
    x.fails = 0;
  });
  if (lastGoal && !lastLevel) updateSave((s) => { s.unlockedLevel = Math.max(s.unlockedLevel, li + 1); });
  const lines = dict.peek().passLines;
  sfx('pass');
  result.value = { kind: 'pass', stars: st, contacts: n, lastGoal, lastLevel, line: lines[Math.floor(Math.random() * lines.length)] };

  // a friend's challenge on this goal
  const ch = save.peek().challenge;
  if (ch && ch.level === l.id && ch.goal === ls.goal && n <= ch.n) {
    updateSave((s) => { delete s.challenge; });
    toast({ title: t('ui.challengeWon'), text: t('ui.challengeWonText', { n, friend: ch.n }), icon: 'trophy' });
    track('challengeWon', { level: l.id, goal: ls.goal, n, friend: ch.n });
  }

  award('firstPass');
  if (n < g.par) award('lean');
  const after = levelSave.peek();
  if (l.goals.every((_, i) => (after.stars[i] ?? 0) === 3)) award('perfect');
  if (lastGoal && lastLevel) award('allLevels');
}

// ---------- moving around ----------
export function goToGoal(i: number) {
  updateLevel((x) => { x.goal = i; x.fails = 0; });
  result.value = null;
  resetScene();
  goalOpened(save.peek().current, i);
}

export function nextGoal() {
  goToGoal(Math.min(level.peek().goals.length - 1, levelSave.peek().goal + 1));
}

/** Open a level. The first visit announces the blocks it unlocks. */
/** share "I solved this goal with n contacts, can you?" without the ladder */
export async function challengeFriend(n: number) {
  const l = level.peek();
  const g = levelSave.peek().goal;
  const d = dict.peek().levels[l.id];
  const title = (d.goals as Record<string, { title: string }>)[l.goals[g].id].title;
  const url = location.origin + location.pathname + encodeChallenge({ level: l.id, goal: g, n });
  const text = t('ui.challengeText', { goal: title, level: d.name, n });
  try {
    if (navigator.share) await navigator.share({ title: 'Rung', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); toast({ title: t('ui.shared'), text: url, icon: 'link' }); }
    track('challenge', { level: l.id, goal: g, n });
  } catch { /* cancelled */ }
}

/** open a friend's challenge: the goal opens even if the player has not reached it */
export function takeChallenge(c: Challenge) {
  updateSave((s) => {
    s.challenge = c;
    s.unlockedLevel = Math.max(s.unlockedLevel, levelIndex(c.level));
    const ls = s.levels[c.level];
    ls.unlocked = Math.max(ls.unlocked, c.goal);
    ls.goal = c.goal;
    ls.fails = 0;
  });
  track('challengeOpen', { level: c.level, goal: c.goal, n: c.n });
  openLevel(c.level);
}

export function openLevel(id: LevelId) {
  stopRun();
  stopDrive();
  const first = !save.peek().seen.includes(id);
  updateSave((s) => {
    s.current = id;
    if (!s.seen.includes(id)) s.seen.push(id);
  });
  batch(() => {
    sandbox.value = false;
    job.value = null;
    result.value = null;
    screen.value = 'game';
  });
  resetScene();
  goalOpened(id, save.peek().levels[id].goal);
  if (first && levelIndex(id) > 0) {
    const blocks = LEVELS[levelIndex(id)].teaches.map((b) => dict.peek().blocks[b].name).join(', ') || t('ui.allBlocks');
    toast({ title: t('ui.unlocked'), text: blocks, icon: 'unlock' });
    sfx('unlock');
  }
}

export function nextLevel() {
  const i = levelIndex(save.peek().current);
  if (i < LEVELS.length - 1) openLevel(LEVELS[i + 1].id);
}

export function leaveGame(to: 'menu' | 'levels' | 'manual' = 'menu') {
  stopRun();
  stopDrive();
  result.value = null;
  if (sandbox.peek()) { sandbox.value = false; screen.value = to === 'levels' ? 'sandbox' : to; return; }
  if (job.peek()) { job.value = null; screen.value = to === 'levels' ? 'repair' : to; return; }
  screen.value = to;
}

/** free play on any machine: every block, no goals, drive it yourself */
export function openSandbox(id: LevelId) {
  stopRun();
  stopDrive();
  updateSave((s) => { s.current = id; });
  batch(() => {
    job.value = null;
    sandbox.value = true;
    result.value = null;
    mode.value = 'edit';
    screen.value = 'game';
  });
  resetScene();
  track('sandbox', { level: id });
}

export function clearLadder() {
  const id = save.peek().current;
  const j = job.peek();
  rememberLadder();
  // in the repair shop, "start over" brings back the ladder as it was handed over
  updateLevel((x) => { x.program = j ? freshJob(j).program : freshLevel(id).program; });
}

/** a repair job: the machine, someone else's buggy ladder, one goal's tests */
export function openJob(j: Job) {
  stopRun();
  stopDrive();
  updateSave((s) => { s.current = j.level; });
  batch(() => {
    sandbox.value = false;
    job.value = j;
    result.value = null;
    mode.value = 'edit';
    screen.value = 'game';
  });
  resetScene();
  track('job', { job: j.id });
}

/** the next job the player can open, after this one */
export function nextJob(): Job | null {
  const j = job.peek();
  const i = j ? JOBS.indexOf(j) : -1;
  return JOBS.slice(i + 1).find((x) => levelIndex(x.level) <= save.peek().unlockedLevel) ?? null;
}

// ---------- test drive: the player works the buttons ----------
let stopLoop: (() => void) | null = null;
/** when each hold button was last pressed, so a very quick tap still counts */
const lastDown: Record<string, number> = {};
export const pressDrive = (id: string, down: boolean) => {
  if (down) lastDown[id] = performance.now();
  driveInput.value = { ...driveInput.peek(), [id]: down };
};
const MIN_PRESS_MS = 150;

export function startDrive() {
  track('drive', { level: save.peek().current, goal: levelSave.peek().goal });
  result.value = null;
  mode.value = 'drive';
  driveInput.value = {};
  award('tinkerer');
  const l = level.peek();
  const m = l.machine;
  const sc = m.drive.scenario;
  const sigs = signalsFor(l).map((s) => s.id);
  let w = m.init(sc);
  let ext = m.drive.makeExt();
  let plc = newPlc(sigs);
  let broken = false;
  let resets = driveResets.peek();
  let acc = 0;
  let last = performance.now();
  let raf = 0;
  let tt = 0;
  failKind.value = null;

  const loop = (now: number) => {
    if (driveResets.peek() !== resets) {
      resets = driveResets.peek();
      w = m.init(sc);
      ext = m.drive.makeExt();
      plc = newPlc(sigs);
      broken = false;
      batch(() => { failKind.value = null; caption.value = null; });
    }
    acc += Math.max(0, Math.min(0.1, (now - last) / 1000)) * speed();
    last = now;
    const raw = driveInput.peek();
    const inp: Record<string, boolean> = { ...raw };
    for (const [id, at] of Object.entries(lastDown)) if (now - at < MIN_PRESS_MS) inp[id] = true;
    let e = ext(inp, 0);
    while (acc >= DT && !broken) {
      acc -= DT;
      tt += DT;
      e = ext(inp, DT);
      plc = scan(levelSave.peek().program, plc, m.sense(w, e), DT, m.senseNum?.(w, e) ?? {});
      const f = m.act(w, plc.sig, e, DT, sc);
      if (f) {
        broken = true;
        sfx('fail');
        collect(f);
        const headline = (dict.peek().levels[l.id].fails as Record<string, { headline: string }>)[f].headline;
        batch(() => {
          failKind.value = f;
          caption.value = { label: t('ui.broken'), text: `${headline} ${t('ui.tapReset')}` };
        });
      }
    }
    if (broken) acc = 0;
    show({ t: tt, view: m.view(w, e), sig: plc.sig, prev: plc.prev, acc: plc.acc, count: plc.count, num: plc.num });
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  stopLoop = () => cancelAnimationFrame(raf);
}

export function stopDrive() {
  if (!stopLoop) return;
  stopLoop();
  stopLoop = null;
  batch(() => {
    caption.value = null;
    live.value = null;
    mode.value = 'edit';
  });
  resetScene();
}

/**
 * Dev only: show one exact moment of a run, for recording demo clips.
 * spec: "level.goal.test.seconds", program in the share-link format.
 */
export function captureAt(level: LevelId, goal: number, test: number, at: number, program: Program) {
  updateSave((s) => {
    s.coach = 3;
    s.settings.stats = false;
    s.unlockedLevel = Math.max(s.unlockedLevel, levelIndex(level));
    const ls = s.levels[level];
    ls.unlocked = Math.max(ls.unlocked, goal);
    ls.goal = goal;
    ls.program = program;
  });
  openLevel(level);
  const l = LEVELS[levelIndex(level)];
  const g = l.goals[goal];
  const r = runScenario(l.machine, program, g.scenarios[test], signalsFor(l).map((s) => s.id));
  const i = Math.min(r.frames.length - 1, Math.round(at / DT));
  const scen = dict.peek().levels[level].scenarios as Record<string, string>;
  // after the game screen has mounted, which resets the scene
  setTimeout(() => batch(() => {
    mode.value = 'run';
    runIndex.value = test;
    caption.value = { label: t('ui.testOf', { n: test + 1, total: g.scenarios.length }), text: scen[r.scenario.id] };
    failKind.value = r.fail && i === r.frames.length - 1 ? r.fail : null;
    show(r.frames[i]);
  }), 300);
  return { frames: r.frames.length, fail: r.fail ?? null };
}
