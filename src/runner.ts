// Plays the test scenarios and runs the test drive loop. Writes signals only.
import { batch } from '@preact/signals';
import { countContacts, type Signals } from './sim/ladder';
import {
  CAR_DRIVE_TIME, CAR_OUT, CAR_PARKED, DT, frameIndex, newWorld, runScenario, step, type Frame, type Result,
} from './sim/garage';
import { FAILS, GOALS, stars } from './sim/levels';
import { caption, driveInput, failKind, frame, liveSig, mode, result, save, updateSave } from './state';

const sameSig = (a: Signals | null, b: Signals | null) =>
  !!a && !!b && (Object.keys(a) as (keyof Signals)[]).every((k) => a[k] === b[k]);

/** Show a frame; ladder highlights only update when a signal actually flips. */
function show(f: Frame, live = true) {
  batch(() => {
    frame.value = f;
    const s = live ? f.sig : null;
    if (!sameSig(liveSig.peek(), s)) liveSig.value = s;
  });
}

export function resetScene() {
  const sc = GOALS[save.peek().goal].scenarios[0];
  const w = newWorld(sc.start.pos, sc.start.car === 'parked' ? CAR_PARKED : CAR_OUT);
  batch(() => {
    show({ t: 0, pos: w.pos, carX: w.carX, sig: w.sig }, false);
    failKind.value = null;
  });
}

// ---------- tests ----------
interface Token { stop: boolean; abort?: () => void }
let token: Token = { stop: false };

const STOPPED = new Error('stopped');

/** Wait, but end at once if the run is stopped. */
const sleep = (ms: number, t: Token) =>
  new Promise<void>((res, rej) => {
    const id = setTimeout(() => (t.stop ? rej(STOPPED) : res()), ms);
    t.abort = () => { clearTimeout(id); rej(STOPPED); };
  });

function play(frames: Frame[], t: Token) {
  return new Promise<void>((res, rej) => {
    const t0 = performance.now();
    let raf = 0;
    t.abort = () => { cancelAnimationFrame(raf); rej(STOPPED); };
    const tick = (now: number) => {
      if (t.stop) return rej(STOPPED);
      const i = frameIndex(now - t0, frames.length);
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

export async function runTests() {
  stopDrive();
  const s = save.peek();
  const goal = GOALS[s.goal];
  const results: Result[] = goal.scenarios.map((sc) => runScenario(s.program, sc));
  stopRun();
  const t: Token = (token = { stop: false });
  batch(() => {
    result.value = null;
    failKind.value = null;
    mode.value = 'run';
  });
  try {
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      batch(() => {
        caption.value = { label: `Test ${i + 1} of ${results.length}`, text: r.scenario.title };
        failKind.value = null;
        show(r.frames[0]);
      });
      await sleep(900, t);
      await play(r.frames, t);
      if (r.fail) {
        failKind.value = r.fail;
        await sleep(1300, t);
        const fails = s.failsOnGoal + 1;
        updateSave((x) => { x.failsOnGoal = fails; });
        result.value = { kind: 'fail', fail: r.fail, test: i, of: results.length, hintOpen: fails >= 3 };
        return;
      }
      await sleep(350, t);
    }
    pass();
  } catch {
    /* stopped by the player */
  } finally {
    // only clean up if no newer run has started since
    if (token === t) {
      batch(() => {
        caption.value = null;
        if (mode.peek() === 'run') mode.value = 'edit';
        liveSig.value = null;
      });
      if (t.stop) resetScene();
    }
  }
}

function pass() {
  const s = save.peek();
  const n = countContacts(s.program);
  const st = stars(n, GOALS[s.goal].par);
  const last = s.goal === GOALS.length - 1;
  updateSave((x) => {
    x.stars[x.goal] = Math.max(x.stars[x.goal] ?? 0, st);
    x.unlocked = Math.max(x.unlocked, Math.min(GOALS.length - 1, x.goal + 1));
    x.failsOnGoal = 0;
  });
  result.value = { kind: 'pass', stars: st, contacts: n, last };
}

export function nextGoal() {
  updateSave((x) => { x.goal = Math.min(GOALS.length - 1, x.goal + 1); });
  result.value = null;
  resetScene();
}

export function goToGoal(i: number) {
  updateSave((x) => { x.goal = i; x.failsOnGoal = 0; });
  result.value = null;
  resetScene();
}

// ---------- test drive: the player presses the remote ----------
let stopLoop: (() => void) | null = null;

export function startDrive() {
  result.value = null;
  mode.value = 'drive';
  driveInput.value = { held: false, carIn: false, resetCount: 0 };
  let w = newWorld(0, CAR_OUT);
  let carX = CAR_OUT;
  let broken = false;
  let resets = 0;
  let acc = 0;
  let last = performance.now();
  let raf = 0;
  const carSpeed = (CAR_PARKED - CAR_OUT) / CAR_DRIVE_TIME;
  failKind.value = null;

  const loop = (now: number) => {
    const inp = driveInput.peek();
    if (inp.resetCount !== resets) {
      resets = inp.resetCount;
      w = newWorld(0, CAR_OUT);
      carX = CAR_OUT;
      broken = false;
      batch(() => { failKind.value = null; caption.value = null; });
    }
    acc += Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    while (acc >= DT && !broken) {
      acc -= DT;
      const target = inp.carIn ? CAR_PARKED : CAR_OUT;
      carX += Math.sign(target - carX) * Math.min(Math.abs(target - carX), carSpeed * DT);
      const f = step(w, save.peek().program, inp.held, carX);
      if (f) {
        broken = true;
        batch(() => {
          failKind.value = f;
          caption.value = { label: 'Broken.', text: `${FAILS[f].headline} Tap Reset.` };
        });
      }
    }
    if (broken) acc = 0;
    show({ t: w.t, pos: w.pos, carX: w.carX, sig: w.sig });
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
    liveSig.value = null;
    mode.value = 'edit';
  });
  resetScene();
}
