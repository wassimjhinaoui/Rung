import { useSignalEffect } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { countContacts } from '../sim/ladder';
import { FAILS, GOALS } from '../sim/levels';
import { caption, driveInput, failKind, frame, mode, result, save } from '../state';
import { goToGoal, nextGoal, resetScene, runTests, startDrive, stopDrive, stopRun } from '../runner';
import { createScene } from './scene';
import { Ladder } from './Ladder';
import { Sheet, closeSheet } from './Sheet';

export function App() {
  useSignalEffect(() => { document.body.dataset.mode = mode.value; });
  useEffect(resetScene, []);
  return (
    <div id="app">
      <GoalBar />
      <Stage />
      <Ladder />
      <Bar />
      <ResultPanel />
      <Sheet />
    </div>
  );
}

function GoalBar() {
  const s = save.value;
  const g = GOALS[s.goal];
  return (
    <header class="goalbar">
      <ol class="pips" aria-label="Goals">
        {GOALS.map((goal, i) => (
          <li key={i}>
            <button
              aria-label={`Goal ${i + 1}: ${goal.title}${s.stars[i] ? `, ${s.stars[i]} stars` : ''}`}
              aria-current={i === s.goal ? 'step' : undefined}
              data-stars={s.stars[i] || undefined}
              disabled={i > s.unlocked || mode.value !== 'edit'}
              onClick={() => goToGoal(i)}
            >
              {i + 1}
            </button>
          </li>
        ))}
      </ol>
      <div class="goal-copy">
        <h1 class="goal-title">{g.title}</h1>
        <p class="goal-text">{g.text}</p>
      </div>
    </header>
  );
}

/** The SVG scene is drawn imperatively for speed; signals push frames into it. */
function Stage() {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof createScene> | null>(null);
  useEffect(() => {
    scene.current = createScene(host.current!);
    if (frame.peek()) scene.current.render(frame.peek()!);
    return () => { scene.current?.root.remove(); scene.current = null; };
  }, []);
  useSignalEffect(() => { const f = frame.value; if (f) scene.current?.render(f); });
  useSignalEffect(() => { const k = failKind.value; scene.current?.fail(k); });

  const cap = caption.value;
  return (
    <div class="stage">
      <div class="scene-host" ref={host} />
      <div class={`caption${cap ? ' shown' : ''}`} aria-live="polite">
        {cap && <><b>{cap.label}</b> {cap.text}</>}
      </div>
      {mode.value === 'drive' && <DriveControls />}
    </div>
  );
}

function DriveControls() {
  const inp = driveInput.value;
  const set = (patch: Partial<typeof inp>) => { driveInput.value = { ...driveInput.peek(), ...patch }; };
  const hold = (held: boolean) => (e: Event) => { e.preventDefault(); set({ held }); };
  const key = (held: boolean) => (e: KeyboardEvent) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) hold(held)(e);
  };
  return (
    <div class="drive-controls">
      <button
        class={`hold${inp.held ? ' on' : ''}`}
        onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerLeave={hold(false)} onPointerCancel={hold(false)}
        onKeyDown={key(true)} onKeyUp={key(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        Hold remote
      </button>
      <button onClick={() => set({ carIn: !inp.carIn })}>{inp.carIn ? 'Car out' : 'Car in'}</button>
      <button onClick={() => set({ carIn: false, held: false, resetCount: inp.resetCount + 1 })}>Reset</button>
    </div>
  );
}

function Bar() {
  const m = mode.value;
  const n = countContacts(save.value.program);
  const par = GOALS[save.value.goal].par;
  return (
    <footer class="bar">
      <span class="count">{n} contact{n === 1 ? '' : 's'}, best known {par}</span>
      <button class="drive" disabled={m === 'run'} onClick={() => { closeSheet(); m === 'drive' ? stopDrive() : startDrive(); }}>
        {m === 'drive' ? 'Back to editing' : 'Test drive'}
      </button>
      <button class="run primary" onClick={() => { closeSheet(); m === 'run' ? stopRun() : runTests(); }}>
        {m === 'run' ? 'Stop' : 'Run tests'}
      </button>
    </footer>
  );
}

function ResultPanel() {
  const r = result.value;
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => { primary.current?.focus(); }, [r]);
  if (!r) return null;
  const close = () => { result.value = null; failKind.value = null; };

  if (r.kind === 'fail') {
    const f = FAILS[r.fail];
    return (
      <div class="result fail" role="dialog" aria-live="assertive">
        <p class="result-kicker">Test {r.test + 1} of {r.of} failed</p>
        <h2>{f.headline}</h2>
        <details open={r.hintOpen}><summary>Show a hint</summary><p>{f.hint}</p></details>
        <div class="result-actions">
          <button onClick={() => runTests()}>Watch again</button>
          <button class="primary" ref={primary} onClick={close}>Fix the ladder</button>
        </div>
      </div>
    );
  }

  const goal = GOALS[save.value.goal];
  const n = goal.scenarios.length;
  const tip = r.stars === 3
    ? (r.contacts < goal.par ? 'Fewer contacts than our best. Nice.' : 'As lean as our best solution.')
    : `Our best uses ${goal.par} contacts. You used ${r.contacts}.`;
  return (
    <div class="result pass" role="dialog" aria-live="assertive">
      <p class="result-kicker">{n === 1 ? 'Test passed' : `All ${n} tests passed`}</p>
      <h2>{r.last ? 'The garage is safe. Level done.' : `${goal.title}: done.`}</h2>
      <p class="stars" aria-label={`${r.stars} of 3 stars`}>{'★'.repeat(r.stars)}<span>{'★'.repeat(3 - r.stars)}</span></p>
      <p>{tip}</p>
      <div class="result-actions">
        <button onClick={() => { result.value = null; }}>Keep tuning</button>
        {!r.last && <button class="primary" ref={primary} onClick={nextGoal}>Next goal</button>}
      </div>
    </div>
  );
}
