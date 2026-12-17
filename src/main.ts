import '@fontsource/barlow/400.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/800.css';
import './style.css';
import { countContacts, type Contact, type Program } from './sim/ladder';
import { CAR_DRIVE_TIME, CAR_OUT, CAR_PARKED, DT, newWorld, runScenario, step, type Fail, type Frame, type Result } from './sim/garage';
import { FAILS, GOALS, stars } from './sim/levels';
import { createScene } from './ui/scene';
import { renderLadder, type Slot } from './ui/editor';
import { closeSheet, openSheet } from './ui/sheet';

// ---------- saved state ----------
interface Save {
  goal: number;
  unlocked: number;
  program: Program;
  stars: number[];
  failsOnGoal: number;
}
const KEY = 'rung.garage.v1';
const fresh = (): Save => ({
  goal: 0,
  unlocked: 0,
  program: [
    { coil: 'UP', rows: [[]], series: [] },
    { coil: 'DOWN', rows: [[]], series: [] },
  ],
  stars: [],
  failsOnGoal: 0,
});
let save: Save = (() => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (s && Array.isArray(s.program)) return { ...fresh(), ...s };
  } catch { /* first visit */ }
  return fresh();
})();
const persist = () => localStorage.setItem(KEY, JSON.stringify(save));

// ---------- DOM ----------
const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const app = $('#app');
app.innerHTML = `
  <header class="goalbar">
    <ol class="pips" aria-label="Goals"></ol>
    <div class="goal-copy">
      <h1 class="goal-title"></h1>
      <p class="goal-text"></p>
    </div>
  </header>
  <div class="stage">
    <div class="scene-host"></div>
    <div class="caption" aria-live="polite"></div>
    <div class="drive-controls" hidden>
      <button class="hold">Hold remote</button>
      <button class="car-toggle">Car in</button>
      <button class="drive-reset">Reset</button>
    </div>
  </div>
  <main class="editor" aria-label="Ladder"></main>
  <footer class="bar">
    <span class="count"></span>
    <button class="drive">Test drive</button>
    <button class="run primary">Run tests</button>
  </footer>
  <div class="result" hidden role="dialog" aria-live="assertive"></div>
`;
const scene = createScene($('.scene-host'));
const editor = $('.editor');
const caption = $('.caption');
const result = $('.result');
const runBtn = $<HTMLButtonElement>('.run');
const driveBtn = $<HTMLButtonElement>('.drive');

type Mode = 'edit' | 'run' | 'drive';
let mode: Mode = 'edit';
let liveFrame: Frame | null = null;
let lastKey = '';

function drawEditor(force = false) {
  const sig = mode === 'edit' ? null : liveFrame?.sig ?? null;
  const key = JSON.stringify(sig) + mode;
  if (!force && key === lastKey) return;
  lastKey = key;
  const scroll = editor.scrollTop;
  renderLadder(editor, {
    program: save.program,
    signals: sig,
    locked: mode === 'run',
    onAdd: addAt,
    onEdit: editAt,
  });
  editor.scrollTop = scroll;
}

function drawHeader() {
  const g = GOALS[save.goal];
  $('.goal-title').textContent = g.title;
  $('.goal-text').textContent = g.text;
  const pips = $('.pips');
  pips.replaceChildren(...GOALS.map((goal, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.textContent = String(i + 1);
    b.setAttribute('aria-label', `Goal ${i + 1}: ${goal.title}${save.stars[i] ? `, ${save.stars[i]} stars` : ''}`);
    b.disabled = i > save.unlocked || mode !== 'edit';
    if (i === save.goal) b.setAttribute('aria-current', 'step');
    if (save.stars[i]) b.dataset.stars = String(save.stars[i]);
    b.onclick = () => { save.goal = i; save.failsOnGoal = 0; persist(); drawAll(); };
    li.appendChild(b);
    return li;
  }));
  const n = countContacts(save.program);
  $('.count').textContent = `${n} contact${n === 1 ? '' : 's'}, best known ${g.par}`;
}

function drawAll() {
  drawHeader();
  drawEditor(true);
}

// ---------- editing ----------
function mutate(fn: (p: Program) => void) {
  fn(save.program);
  // drop empty extra branches
  for (const r of save.program) r.rows = r.rows.filter((row, i) => i === 0 || row.length);
  persist();
  drawAll();
}

function addAt(slot: Slot) {
  openSheet('Add a contact', null, ({ contact }) => {
    if (!contact) return;
    mutate((p) => {
      const r = p[slot.rung];
      if (slot.kind === 'newRow') r.rows.push([contact]);
      else if (slot.kind === 'row') r.rows[slot.row].splice(slot.index, 0, contact);
      else r.series.splice(slot.index, 0, contact);
    });
  });
}

function editAt(slot: Slot, c: Contact) {
  openSheet('Change contact', c, ({ contact, remove }) => {
    mutate((p) => {
      const r = p[slot.rung];
      const list = slot.kind === 'row' ? r.rows[slot.row] : slot.kind === 'series' ? r.series : null;
      if (!list || slot.kind === 'newRow') return;
      if (remove) list.splice(slot.index, 1);
      else if (contact) list[slot.index] = contact;
    });
  });
}

// ---------- running the tests ----------
let cancel = () => {};
const sleep = (ms: number, token: { stop: boolean }) =>
  new Promise<void>((res) => setTimeout(res, ms)).then(() => { if (token.stop) throw new Error('stopped'); });

function playFrames(frames: Frame[], token: { stop: boolean }) {
  return new Promise<void>((res, rej) => {
    const t0 = performance.now();
    const tick = (now: number) => {
      if (token.stop) return rej(new Error('stopped'));
      const i = Math.min(frames.length - 1, Math.floor((now - t0) / 1000 / DT));
      liveFrame = frames[i];
      scene.render(liveFrame);
      drawEditor();
      if (i >= frames.length - 1) res();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

function setMode(m: Mode) {
  mode = m;
  document.body.dataset.mode = m;
  runBtn.textContent = m === 'run' ? 'Stop' : 'Run tests';
  driveBtn.textContent = m === 'drive' ? 'Back to editing' : 'Test drive';
  driveBtn.disabled = m === 'run';
  $('.drive-controls').hidden = m !== 'drive';
  drawAll();
}

async function runTests() {
  closeSheet();
  result.hidden = true;
  const goal = GOALS[save.goal];
  const results: Result[] = goal.scenarios.map((s) => runScenario(save.program, s));
  const token = { stop: false };
  cancel = () => { token.stop = true; };
  setMode('run');
  scene.fail(null);
  try {
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      caption.innerHTML = `<b>Test ${i + 1} of ${results.length}</b> ${r.scenario.title}`;
      caption.classList.add('shown');
      liveFrame = r.frames[0];
      scene.render(liveFrame);
      scene.fail(null);
      drawEditor();
      await sleep(900, token);
      await playFrames(r.frames, token);
      if (r.fail) {
        scene.fail(r.fail);
        await sleep(1300, token);
        showFail(r.fail, i, results.length);
        return;
      }
      await sleep(350, token);
    }
    showPass();
  } catch {
    /* stopped by the player */
  } finally {
    caption.classList.remove('shown');
    if (mode === 'run') setMode('edit');
    cancel = () => {};
  }
}

function showFail(kind: Fail, i: number, n: number) {
  save.failsOnGoal++;
  persist();
  const f = FAILS[kind];
  result.className = 'result fail';
  result.innerHTML = `
    <p class="result-kicker">Test ${i + 1} of ${n} failed</p>
    <h2>${f.headline}</h2>
    <details ${save.failsOnGoal >= 3 ? 'open' : ''}><summary>Show a hint</summary><p>${f.hint}</p></details>
    <div class="result-actions">
      <button class="again">Watch again</button>
      <button class="primary fix">Fix the ladder</button>
    </div>`;
  result.hidden = false;
  ($('.result .fix') as HTMLButtonElement).onclick = () => { result.hidden = true; scene.fail(null); };
  ($('.result .again') as HTMLButtonElement).onclick = () => runTests();
  ($('.result .fix') as HTMLButtonElement).focus();
}

function showPass() {
  const goal = GOALS[save.goal];
  const n = countContacts(save.program);
  const s = stars(n, goal.par);
  save.stars[save.goal] = Math.max(save.stars[save.goal] ?? 0, s);
  const last = save.goal === GOALS.length - 1;
  save.unlocked = Math.max(save.unlocked, Math.min(GOALS.length - 1, save.goal + 1));
  save.failsOnGoal = 0;
  persist();
  const tip = s === 3
    ? (n < goal.par ? 'Fewer contacts than our best. Nice.' : 'As lean as our best solution.')
    : `Our best uses ${goal.par} contacts. You used ${n}.`;
  result.className = 'result pass';
  result.innerHTML = `
    <p class="result-kicker">${goal.scenarios.length === 1 ? 'Test passed' : `All ${goal.scenarios.length} tests passed`}</p>
    <h2>${last ? 'The garage is safe. Level done.' : `${goal.title}: done.`}</h2>
    <p class="stars" aria-label="${s} of 3 stars">${'★'.repeat(s)}<span>${'★'.repeat(3 - s)}</span></p>
    <p>${tip}</p>
    <div class="result-actions">
      <button class="again">Keep tuning</button>
      ${last ? '' : '<button class="primary next">Next goal</button>'}
    </div>`;
  result.hidden = false;
  ($('.result .again') as HTMLButtonElement).onclick = () => { result.hidden = true; };
  const next = $('.result .next') as HTMLButtonElement | null;
  if (next) {
    next.onclick = () => { result.hidden = true; save.goal++; persist(); drawAll(); resetScene(); };
    next.focus();
  }
  drawHeader();
}

runBtn.onclick = () => (mode === 'run' ? cancel() : runTests());

// ---------- test drive: you press the remote yourself ----------
let drive: { stop: () => void } | null = null;

function startDrive() {
  result.hidden = true;
  closeSheet();
  setMode('drive');
  let w = newWorld(0, CAR_OUT);
  let held = false;
  let carIn = false;
  let carX = CAR_OUT;
  let broken = false;
  let acc = 0;
  let last = performance.now();
  let raf = 0;
  const hold = $<HTMLButtonElement>('.hold');
  const carBtn = $<HTMLButtonElement>('.car-toggle');
  const press = (on: boolean) => (e: Event) => { e.preventDefault(); held = on; hold.classList.toggle('on', on); };
  hold.onpointerdown = press(true);
  hold.onpointerup = hold.onpointerleave = hold.onpointercancel = press(false);
  hold.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') press(true)(e); };
  hold.onkeyup = (e) => { if (e.key === ' ' || e.key === 'Enter') press(false)(e); };
  carBtn.onclick = () => { carIn = !carIn; carBtn.textContent = carIn ? 'Car out' : 'Car in'; };
  carBtn.textContent = 'Car in';
  $<HTMLButtonElement>('.drive-reset').onclick = () => {
    w = newWorld(0, CAR_OUT); carIn = false; carX = CAR_OUT; broken = false;
    carBtn.textContent = 'Car in'; scene.fail(null); caption.classList.remove('shown');
  };
  scene.fail(null);
  const speed = (CAR_PARKED - CAR_OUT) / CAR_DRIVE_TIME;
  const loop = (now: number) => {
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    while (acc >= DT && !broken) {
      acc -= DT;
      const target = carIn ? CAR_PARKED : CAR_OUT;
      carX += Math.sign(target - carX) * Math.min(Math.abs(target - carX), speed * DT);
      const f = step(w, save.program, held, carX);
      if (f) {
        broken = true;
        scene.fail(f);
        caption.innerHTML = `<b>Broken.</b> ${FAILS[f].headline} Tap Reset.`;
        caption.classList.add('shown');
      }
    }
    if (broken) acc = 0;
    liveFrame = { t: w.t, pos: w.pos, carX: w.carX, sig: w.sig };
    scene.render(liveFrame);
    drawEditor();
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  drive = {
    stop: () => {
      cancelAnimationFrame(raf);
      caption.classList.remove('shown');
      scene.fail(null);
    },
  };
}

driveBtn.onclick = () => {
  if (mode === 'drive') {
    drive?.stop();
    drive = null;
    setMode('edit');
    resetScene();
  } else startDrive();
};

function resetScene() {
  const sc = GOALS[save.goal].scenarios[0];
  const w = newWorld(sc.start.pos, sc.start.car === 'parked' ? CAR_PARKED : CAR_OUT);
  scene.render({ t: 0, pos: w.pos, carX: w.carX, sig: w.sig });
  scene.fail(null);
}

setMode('edit');
resetScene();
