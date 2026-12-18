// The play screen: goal, machine, ladder, controls, results.
import { useSignalEffect } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { Check, ChevronLeft, Gauge, Play, Repeat2, RotateCcw, Skull, Sparkles, Square, Swords, Wrench, X } from 'lucide-preact';
import { signalsFor } from '../sim/levels';
import { caption, driveInput, driveResets, failKind, frame, goal, job, level, levelSave, mode, result, runIndex, sandbox, save, updateSave } from '../state';
import { BlockDemo } from './Demo';
import { play } from '../feedback';
import { dict, lang, sigText, t } from '../i18n';
import {
  challengeFriend, cycleSpeed, goToGoal, leaveGame, nextGoal, nextJob, nextLevel, openJob, pressDrive, resetScene, runTests, startDrive, stopDrive, stopRun,
} from '../runner';
import { SCENES, type Scene } from './scenes';
import { Ladder } from './Ladder';
import { Sheet, closeSheet, openBlocksSheet } from './Sheet';
import { StarRow } from './bits';
import { coachStep } from './Coach';
import { track } from '../stats';
import { HintFix } from './HintFix';

export function Game() {
  useSignalEffect(() => { document.body.dataset.mode = mode.value; });
  useEffect(() => { resetScene(); return () => { delete document.body.dataset.mode; }; }, []);
  return (
    <div id="game">
      <GoalBar />
      <Stage />
      <Ladder />
      <Bar />
      <ResultPanel />
      <Sheet />
      <NewBlocks />
    </div>
  );
}

function GoalBar() {
  const lv = level.value;
  const ls = levelSave.value;
  const g = dict.value.levels[lv.id];
  const goalText = (g.goals as Record<string, { title: string; text: string }>)[goal.value.id];
  const j = job.value;
  if (j) {
    const jt = (dict.value.jobs as Record<string, { title: string; ticket: string }>)[j.id];
    return (
      <header class="goalbar job-bar">
        <button class="back" aria-label={`${t('ui.repair')}: ${jt.title}`} onClick={() => leaveGame('levels')}>
          <ChevronLeft size={20} /><span>{t('ui.repair')}</span>
        </button>
        <h1 class="goal-title">{jt.title}</h1>
        <p class="job-ticket"><Wrench size={16} aria-hidden="true" /><span><strong>{g.name}.</strong> {jt.ticket}</span></p>
        <p class="goal-text">{t('ui.jobGoal')}</p>
        <TestList />
      </header>
    );
  }
  if (sandbox.value) {
    return (
      <header class="goalbar sandbox-bar">
        <button class="back" aria-label={`${t('ui.sandbox')}: ${g.name}`} onClick={() => leaveGame('levels')}>
          <ChevronLeft size={20} /><span>{t('ui.sandbox')}</span>
        </button>
        <h1 class="goal-title">{g.name}</h1>
        <p class="goal-text">{t('ui.sandboxText')}</p>
      </header>
    );
  }
  return (
    <header class="goalbar">
      <button class="back" aria-label={`${t('ui.levels')}: ${g.name}`} onClick={() => leaveGame('levels')}>
        <ChevronLeft size={20} /><span>{g.name}</span>
      </button>
      <ol class="pips" aria-label={t('ui.levels')}>
        {lv.goals.map((gg, i) => {
          const gt = (g.goals as Record<string, { title: string }>)[gg.id];
          return (
            <li key={i}>
              <button
                aria-label={`${t('ui.goalOf', { n: i + 1, total: lv.goals.length })}: ${gt.title}`}
                aria-current={i === ls.goal ? 'step' : undefined}
                data-stars={ls.stars[i] || undefined}
                disabled={i > ls.unlocked || mode.value !== 'edit'}
                onClick={() => goToGoal(i)}
              >
                {i + 1}
              </button>
            </li>
          );
        })}
      </ol>
      <h1 class="goal-title">{goalText.title}</h1>
      <p class="goal-text">{goalText.text}</p>
      {(goal.value.introduces || (save.value.challenge?.level === lv.id && save.value.challenge.goal === ls.goal)) && (
        <div class="goal-chips">
      {goal.value.introduces && (
        <button class="intro-chip" onClick={() => {
          openBlocksSheet(t('ui.newOnGoal'), goal.value.introduces!);
          track('intro', { level: lv.id, goal: ls.goal });
        }}>
          <Sparkles size={16} aria-hidden="true" />
          <span>{t('ui.newOnGoal')}: {goal.value.introduces.map((b) => dict.value.blocks[b].name).join(', ')}</span>
        </button>
      )}
      {save.value.challenge?.level === lv.id && save.value.challenge.goal === ls.goal && (
        <p class="intro-chip challenge-chip"><Swords size={16} aria-hidden="true" />{t('ui.challengeChip', { n: save.value.challenge.n })}</p>
      )}
        </div>
      )}
      <TestList />
    </header>
  );
}

type TestState = 'idle' | 'running' | 'passed' | 'failed';

/** the goal's tests, in the order they run, with live ticks during a run */
function TestList() {
  const lv = level.value;
  const ls = levelSave.value;
  const scen = goal.value.scenarios;
  const names = dict.value.levels[lv.id].tests as Record<string, string>;
  const earlier = new Set(lv.goals.slice(0, ls.goal).flatMap((g) => g.scenarios.map((s) => s.id)));
  const at = runIndex.value;
  const r = result.value;
  const state = (i: number): TestState => {
    if (mode.value === 'run' && at >= 0) return i < at ? 'passed' : i === at ? 'running' : 'idle';
    if (r?.kind === 'fail') return i < r.test ? 'passed' : i === r.test ? 'failed' : 'idle';
    if (r?.kind === 'pass') return 'passed';
    return 'idle';
  };
  const repeats = scen.some((s) => earlier.has(s.id));
  return (
    <div class="tests">
      <ol class="test-list">
        {scen.map((s, i) => {
          const st = state(i);
          const again = earlier.has(s.id);
          return (
            <li key={s.id} class={`test ${st}${again ? ' again' : ''}`} title={again ? t('ui.again') : undefined}>
              <span class="test-mark" aria-hidden="true">
                {st === 'passed' ? <Check size={13} strokeWidth={3} /> : st === 'failed' ? <X size={13} strokeWidth={3} /> : i + 1}
              </span>
              {again && <Repeat2 size={14} class="test-again" aria-label={t('ui.again')} />}
              <span>{names[s.id]}</span>
            </li>
          );
        })}
      </ol>
      {repeats && <p class="tests-note"><Repeat2 size={14} aria-hidden="true" />{t('ui.againNote')}</p>}
    </div>
  );
}

/** The SVG scene is drawn imperatively for speed; signals push frames into it. */
function Stage() {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const lv = level.value;
  const l = lang.value;
  useEffect(() => {
    const groups = new Map(signalsFor(lv).map((s) => [s.id, s.group]));
    const label = (id: string) => sigText(lv.id, id, groups.get(id) ?? 'relay').short;
    scene.current = SCENES[lv.id](host.current!, label, dict.peek().levels[lv.id].name);
    const f = frame.peek();
    if (f) scene.current.render(f.view, f.sig);
    scene.current.fail(failKind.peek());
    return () => { scene.current?.root.remove(); scene.current = null; };
  }, [lv.id, l]);
  useSignalEffect(() => { const f = frame.value; if (f) scene.current?.render(f.view, f.sig); });
  useSignalEffect(() => { const k = failKind.value; scene.current?.fail(k); });

  const cap = caption.value;
  return (
    <div class={`stage stage-${lv.id}`}>
      <div class="scene-host" ref={host} />
      <div class={`caption${cap ? ' shown' : ''}`} aria-live="polite">
        {cap && <><b>{cap.label}</b> {cap.text}</>}
      </div>
      {mode.value === 'drive' && <DriveControls />}
    </div>
  );
}

function DriveControls() {
  const lv = level.value;
  const inp = driveInput.value;
  const labels = dict.value.levels[lv.id].drive as Record<string, string>;
  const set = (id: string, v: boolean) => { driveInput.value = { ...driveInput.peek(), [id]: v }; };
  return (
    <div class="drive-controls">
      {lv.machine.drive.controls.map((c) => {
        if (c.kind === 'toggle') {
          return (
            <button key={c.id} class={`btn small toggle${inp[c.id] ? ' on' : ''}`} aria-pressed={!!inp[c.id]} onClick={() => set(c.id, !inp[c.id])}>
              <span class="led" />{labels[c.id]}
            </button>
          );
        }
        const hold = (v: boolean) => (e: Event) => { e.preventDefault(); pressDrive(c.id, v); };
        const key = (v: boolean) => (e: KeyboardEvent) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) hold(v)(e); };
        return (
          <button key={c.id} class={`btn small hold hold-${c.id.toLowerCase()}${inp[c.id] ? ' on' : ''}`}
            onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerLeave={hold(false)} onPointerCancel={hold(false)}
            onKeyDown={key(true)} onKeyUp={key(false)} onContextMenu={(e) => e.preventDefault()}>
            {labels[c.id]}
          </button>
        );
      })}
      <button class="btn small" onClick={() => { driveInput.value = {}; driveResets.value++; }}>
        <RotateCcw size={16} />{t('ui.reset')}
      </button>
    </div>
  );
}

function Bar() {
  const m = mode.value;
  const sp = save.value.settings.speed;
  return (
    <footer class="bar">
      <button class="btn speed" aria-label={`${t('ui.speed')} ${sp}×`} title={t('ui.speed')} onClick={cycleSpeed}>
        <Gauge size={18} /><span>{sp}×</span>
      </button>
      <button class={`btn drive${sandbox.value ? " primary" : ""}`} disabled={m === "run"} onClick={() => { closeSheet(); m === 'drive' ? stopDrive() : startDrive(); }}>
        <Wrench size={18} />
        {m === 'drive' ? t('ui.backToEditing') : t('ui.testDrive')}
      </button>
      {!sandbox.value && <button class={`btn primary run${m === 'run' ? ' stop' : ''}${coachStep.value === 2 ? ' coach-target' : ''}`} onClick={() => { closeSheet(); m === 'run' ? stopRun() : runTests(); }}>
        {m === 'run' ? <Square size={16} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        {m === 'run' ? t('ui.stop') : t('ui.runTests')}
      </button>}
    </footer>
  );
}

function ResultPanel() {
  const r = result.value;
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => { primary.current?.focus(); }, [r]);
  if (!r) return null;
  const lv = level.value;
  const d = dict.value.levels[lv.id];
  const close = () => { result.value = null; resetScene(); };

  if (r.kind === 'fail') {
    const f = (d.fails as Record<string, { headline: string; hint: string }>)[r.fail];
    return (
      <div class="result fail" role="dialog" aria-live="assertive">
        <h2>{f.headline}</h2>
        <p class="result-meta">{t('ui.failedOf', { n: r.test + 1, total: r.of })}: {(d.tests as Record<string, string>)[goal.value.scenarios[r.test].id]}</p>
        {r.newDisaster && <p class="chip"><Skull size={14} />{t('ui.newDisaster')}</p>}
        {r.empty && <p class="empty-note">{t('ui.emptyLadder')}</p>}
        <details open={r.hintOpen}
          onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open && !r.hintOpen) track('hint', { level: level.peek().id, goal: levelSave.peek().goal, fail: r.fail }); }}><summary>{t('ui.showHint')}</summary><div class="hint-body"><HintFix level={lv.id} fail={r.fail} /><p>{f.hint}</p></div></details>
        <div class="result-actions">
          <button class="btn" onClick={() => runTests()}>{t('ui.watchAgain')}</button>
          <button class="btn primary" ref={primary} onClick={close}>{t('ui.fixLadder')}</button>
        </div>
      </div>
    );
  }

  const g = goal.value;
  const n = g.scenarios.length;
  const title = (d.goals as Record<string, { title: string }>)[g.id].title;
  const tip = r.stars === 3
    ? (r.contacts < g.par ? t('ui.tipLean') : t('ui.tipPar'))
    : t('ui.tipOver', { par: g.par, n: r.contacts });
  const jb = job.value;
  if (jb) {
    const nx = nextJob();
    const jt = (dict.value.jobs as Record<string, { title: string }>)[jb.id];
    return (
      <div class="result pass" role="dialog" aria-live="assertive">
        <h2>{t('ui.jobDone', { job: jt.title })}</h2>
        <p class="result-meta">{n === 1 ? t('ui.passedOne') : t('ui.passedAll', { n })}. {r.line}</p>
        <StarRow n={r.stars} big />
        <p>{tip}</p>
        <div class="result-actions">
          <button class="btn" onClick={() => { result.value = null; }}>{t('ui.keepTuning')}</button>
          {nx
            ? <button class="btn primary" ref={primary} onClick={() => openJob(nx)}>{t('ui.nextJob')}</button>
            : <button class="btn primary" ref={primary} onClick={() => leaveGame('levels')}>{t('ui.repair')}</button>}
        </div>
      </div>
    );
  }
  const heading = r.lastGoal ? (r.lastLevel ? t('ui.gameDone') : t('ui.levelDone', { level: d.name })) : t('ui.goalDone', { goal: title });
  return (
    <div class="result pass" role="dialog" aria-live="assertive">
      <h2>{heading}</h2>
      <p class="result-meta">{n === 1 ? t('ui.passedOne') : t('ui.passedAll', { n })}. {r.line}</p>
      <StarRow n={r.stars} big />
      <p>{tip}</p>
      <button class="challenge-btn" onClick={() => challengeFriend(r.contacts)}><Swords size={16} aria-hidden="true" />{t('ui.challenge')}</button>
      <div class="result-actions">
        <button class="btn" onClick={() => { result.value = null; }}>{t('ui.keepTuning')}</button>
        {!r.lastGoal && <button class="btn primary" ref={primary} onClick={nextGoal}>{t('ui.nextGoal')}</button>}
        {r.lastGoal && !r.lastLevel && <button class="btn primary" ref={primary} onClick={nextLevel}>{t('ui.nextLevel')}</button>}
        {r.lastGoal && r.lastLevel && <button class="btn primary" ref={primary} onClick={() => leaveGame('manual')}>{t('ui.manual')}</button>}
      </div>
    </div>
  );
}

/** "New block unlocked": a reward card, the first time a goal needs a block the player has never had. */
function NewBlocks() {
  const blocks = (goal.value.introduces ?? []).filter((b) => !(save.value.seenBlocks ?? []).includes(b));
  const show = blocks.length > 0 && !sandbox.value && !job.value && mode.value === 'edit' && !result.value && coachStep.value < 0
    && !document.documentElement.classList.contains('capture');
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!show) return;
    play('unlock');
    btn.current?.focus({ preventScroll: true });
  }, [show, blocks.join()]);
  if (!show) return null;
  const done = () => updateSave((s) => { s.seenBlocks = [...new Set([...(s.seenBlocks ?? []), ...blocks])]; });
  return (
    <div class="unlock-wrap" role="dialog" aria-modal="true" aria-labelledby="unlock-title" onKeyDown={(e) => { if (e.key === 'Escape') done(); }}>
      <div class="unlock-scrim" onClick={done} />
      <div class="unlock-card">
        <div class="unlock-rays" aria-hidden="true" />
        <p class="unlock-badge" id="unlock-title"><Sparkles size={16} aria-hidden="true" />{t('ui.newBlock')}</p>
        {blocks.map((b) => (
          <section key={b} class="unlock-block">
            <h2>{dict.value.blocks[b].name}</h2>
            <BlockDemo b={b} />
            <p>{dict.value.blocks[b].body}</p>
          </section>
        ))}
        <button ref={btn} class="btn primary unlock-go" onClick={done}>{t('ui.tryIt')}</button>
      </div>
    </div>
  );
}
