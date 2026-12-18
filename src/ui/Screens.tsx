// Menu, level map, manual and settings.
import type { ComponentChildren } from 'preact';
import {
  BookOpen, Check, CircleHelp, FlaskConical, Wrench, ChevronLeft, ChevronRight, ListOrdered, Lock, Map as MapIcon, Settings as Cog, Skull, Trophy,
} from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ALL_BLOCKS, DISASTERS, LEVELS, levelIndex, levelTeaching, signalsFor, type BlockId, type LevelId } from '../sim/levels';
import { confirmAsk, freshSave, manualTab, save, screen, updateSave, type ManualTab, type Speed } from '../state';
import { dict, lang, setLang, sigText, t, type Lang } from '../i18n';
import { openJob, openLevel, openSandbox } from '../runner';
import { JOBS } from '../sim/jobs';
import { play } from '../feedback';
import { Progress, StarRow } from './bits';
import { BlockDemo } from './Demo';
import { SCENES } from './scenes';
import { newPlc } from '../sim/ladder';

/** colour family of a block, matching how it is drawn on the ladder */
export const blockKind = (b: BlockId) =>
  b === 'timer' || b === 'offdelay' ? 'timer' : b === 'counter' ? 'counter' : b === 'coil' || b === 'latch' || b === 'relay' ? 'coil' : 'contact';
const done = (id: LevelId) => save.value.levels[id].stars.filter(Boolean).length;
const unlocked = (id: LevelId) => levelIndex(id) <= save.value.unlockedLevel;

function Page({ title, children, back = 'menu' }: { title: string; children: ComponentChildren; back?: 'menu' | 'levels' }) {
  return (
    <div class="page">
      <header class="page-head">
        <button class="icon-btn" aria-label={t('ui.back')} onClick={() => { screen.value = back; }}><ChevronLeft size={22} /></button>
        <h1>{title}</h1>
      </header>
      <div class="page-body">{children}</div>
    </div>
  );
}

// ---------- menu ----------
/** where "Continue" goes: the first unfinished goal, else the last level you opened */
function nextUp(): { level: LevelId; goal: number } {
  const s = save.value;
  for (const l of LEVELS) {
    if (!unlocked(l.id)) break;
    const i = l.goals.findIndex((_, gi) => !s.levels[l.id].stars[gi]);
    if (i >= 0) return { level: l.id, goal: i };
  }
  return { level: s.current, goal: s.levels[s.current].goal };
}

export function Menu() {
  const nu = nextUp();
  const lv = LEVELS[levelIndex(nu.level)];
  const d = dict.value.levels[nu.level];
  const goalTitle = (d.goals as Record<string, { title: string }>)[lv.goals[nu.goal].id].title;
  const fresh = LEVELS.every((l) => !save.value.levels[l.id].stars.some(Boolean));
  const go = () => {
    updateSave((s) => { s.levels[nu.level].goal = Math.max(s.levels[nu.level].goal, 0); if (nu.goal <= s.levels[nu.level].unlocked) s.levels[nu.level].goal = nu.goal; });
    openLevel(nu.level);
  };
  return (
    <div class="menu">
      <div class="menu-top">
        <LangSwitch />
      </div>
      <BrandRung />
      <h1 class="wordmark">Rung</h1>
      <p class="tagline">{t('ui.tagline')}</p>

      <button class="continue" onClick={go}>
        <span class="continue-action">{fresh ? t('ui.start') : t('ui.continue')}
          {!fresh && !save.value.seen.includes(nu.level) && <span class="new-badge">{t('ui.newLevel')}</span>}</span>
        <span class="continue-where">{t('ui.level', { n: levelIndex(nu.level) + 1 })}, {d.name}. {t('ui.goalOf', { n: nu.goal + 1, total: lv.goals.length })}: {goalTitle}</span>
        <Progress done={done(nu.level)} total={lv.goals.length} />
        <ChevronRight class="continue-arrow" size={28} />
      </button>

      <nav class="menu-nav">
        <MenuLink icon={<MapIcon size={20} />} label={t('ui.levels')} onClick={() => { screen.value = 'levels'; }} />
        <MenuLink icon={<BookOpen size={20} />} label={t('ui.manual')} onClick={() => { screen.value = 'manual'; }}
          meta={save.value.disasters.length ? `${t('ui.manualTabs.disasters')}: ${save.value.disasters.length}` : undefined} />
        <MenuLink icon={<FlaskConical size={20} />} label={t('ui.sandbox')} onClick={() => { screen.value = 'sandbox'; }} />
        <MenuLink icon={<Cog size={20} />} label={t('ui.settings')} onClick={() => { screen.value = 'settings'; }} />
        <MenuLink icon={<Wrench size={20} />} label={t('ui.repair')} wide onClick={() => { screen.value = 'repair'; }}
          meta={t('ui.repairMeta', { n: JOBS.filter((j) => !save.value.repair?.[j.id]?.stars[0]).length })} />
      </nav>
    </div>
  );
}

/** The logo is a working rung: hold the contact and current flows to the coil. */
function BrandRung() {
  const [on, setOn] = useState(false);
  const press = (v: boolean) => { if (v !== on) { setOn(v); if (v) play('tap'); } };
  return (
    <svg class={`brand-rung${on ? ' live' : ''}`} viewBox="0 0 360 96" role="img" aria-label="Rung">
      <path class="rail" d="M8 6V90M352 6V90" />
      <path class="wire" d="M8 48H134M186 48H262M318 48H352" />
      <g class="press" tabindex={0} role="button" aria-pressed={on} aria-label={t('ui.pressMe')}
        onPointerDown={() => press(true)} onPointerUp={() => press(false)} onPointerLeave={() => press(false)}
        onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(true); } }}
        onKeyUp={() => press(false)}>
        <rect class="chip-edge" x="134" y="26" width="52" height="50" rx="9" />
        <rect class="chip-face" x="134" y="21" width="52" height="50" rx="9" />
        <path class="plate" d="M150 32V60M170 32V60" />
      </g>
      <circle class="coil-edge" cx="290" cy="53" r="26" />
      <circle class="coil-shape" cx="290" cy="48" r="26" />
      <text class="press-hint" x="160" y="94" text-anchor="middle">{t('ui.pressMe')}</text>
    </svg>
  );
}

function MenuLink({ icon, label, meta, onClick, wide }: { icon: ComponentChildren; label: string; meta?: string; onClick(): void; wide?: boolean }) {
  return (
    <button class={`menu-link${wide ? ' wide' : ''}`} onClick={() => { play('tap'); onClick(); }}>
      {icon}<span>{label}{meta && <small>{meta}</small>}</span>
    </button>
  );
}

function LangSwitch() {
  const opts: [Lang, string][] = [['en', 'EN'], ['fr', 'FR']];
  return (
    <div class="seg small" role="radiogroup" aria-label={t('ui.lang')}>
      {opts.map(([l, label]) => (
        <button key={l} role="radio" aria-checked={lang.value === l} class={lang.value === l ? 'on' : ''} onClick={() => setLang(l)}>{label}</button>
      ))}
    </div>
  );
}

// ---------- repair shop ----------
/** jobs: someone else's ladder with one bug, on machines the player already knows */
export function Repair() {
  return (
    <Page title={t('ui.repair')}>
      <p class="sandbox-intro">{t('ui.repairIntro')}</p>
      <ul class="sandbox-list">
        {JOBS.map((j) => {
          const d = dict.value.levels[j.level];
          const jt = (dict.value.jobs as Record<string, { title: string; ticket: string }>)[j.id];
          const open = unlocked(j.level);
          const st = save.value.repair?.[j.id]?.stars[0] ?? 0;
          return (
            <li key={j.id}>
              <button class={`sandbox-card job-card${open ? '' : ' locked'}`} disabled={!open} onClick={() => { play('tap'); openJob(j); }}>
                <MachinePicture id={j.level} />
                <span class="sandbox-name">{open ? jt.title : t('ui.jobLocked', { n: levelIndex(j.level) + 1 })}</span>
                <span class="sandbox-blurb">{d.name}</span>
                {open && (st ? <StarRow n={st} /> : <span class="job-open">{t('ui.jobOpen')}</span>)}
                {!open && <Lock size={18} class="job-lock" aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}

// ---------- level map ----------
/** free play: pick any machine, every block is there, no goals */
export function Sandbox() {
  return (
    <Page title={t('ui.sandbox')}>
      <p class="sandbox-intro">{t('ui.sandboxIntro')}</p>
      <ul class="sandbox-list">
        {LEVELS.map((l) => {
          const d = dict.value.levels[l.id];
          return (
            <li key={l.id}>
              <button class="sandbox-card" onClick={() => { play('tap'); openSandbox(l.id); }}>
                <MachinePicture id={l.id} />
                <span class="sandbox-name">{d.name}</span>
                <span class="sandbox-blurb">{d.blurb}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}

export function Levels() {
  return (
    <Page title={t('ui.levels')}>
      <ol class="level-ladder">
        {LEVELS.map((l, i) => {
          const d = dict.value.levels[l.id];
          const open = unlocked(l.id);
          const ls = save.value.levels[l.id];
          const stars = ls.stars.reduce((a, b) => a + (b || 0), 0);
          return (
            <li key={l.id} class={done(l.id) === l.goals.length ? 'done' : ''}>
              <button class={`level-card${open ? '' : ' locked'}`} disabled={!open} onClick={() => openLevel(l.id)}>
                <span class="level-num">{open ? i + 1 : <Lock size={18} />}</span>
                <span class="level-main">
                  <span class="level-title">{d.name}</span>
                  <span class="level-blurb">{open ? d.blurb : t('ui.lockedHint', { level: dict.value.levels[LEVELS[i - 1].id].name })}</span>
                  {open && (
                    <span class="level-meta">
                      <Progress done={done(l.id)} total={l.goals.length} />
                      <span>{t('ui.progress', { done: done(l.id), total: l.goals.length })}</span>
                      <span class="star-count" aria-label={t('ui.stars', { n: stars, max: l.goals.length * 3 })}>
                        <StarRow n={stars ? 1 : 0} max={1} />{stars}/{l.goals.length * 3}
                      </span>
                    </span>
                  )}
                  {l.teaches.length ? (
                    <span class="chips">
                      <small>{t('ui.newBlocks')}:</small>
                      {l.teaches.map((b) => <span key={b} class={`chip k-${blockKind(b)}`}>{open ? dict.value.blocks[b].name : '???'}</span>)}
                    </span>
                  ) : <span class="chips"><small>{t('ui.allBlocks')}</small></span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </Page>
  );
}

// ---------- manual ----------
function BlockIcon({ b }: { b: BlockId }) {
  const paths: Record<BlockId, preact.JSX.Element> = {
    contact: <path d="M0 20H18M30 20H48M18 8V32M30 8V32" />,
    nc: <path d="M0 20H18M30 20H48M18 8V32M30 8V32M14 32L34 8" />,
    rise: <path d="M0 20H18M30 20H48M18 8V32M30 8V32M24 27V13M20 17L24 13L28 17" />,
    coil: <><path d="M0 20H12M36 20H48" /><circle cx="24" cy="20" r="12" /></>,
    latch: <><path d="M0 20H12M36 20H48" /><circle cx="24" cy="20" r="12" /><text x="24" y="25" text-anchor="middle">S</text></>,
    branch: <path d="M0 12H48M6 12V30H42V12" />,
    relay: <><path d="M0 20H12M36 20H48" /><circle cx="24" cy="20" r="12" /><text x="24" y="24" text-anchor="middle" class="sm">M1</text></>,
    timer: <><path d="M0 20H8M40 20H48" /><rect x="8" y="8" width="32" height="24" rx="3" /><text x="24" y="24" text-anchor="middle" class="sm">TON</text></>,
    counter: <><path d="M0 20H8M40 20H48" /><rect x="8" y="8" width="32" height="24" rx="3" /><text x="24" y="24" text-anchor="middle" class="sm">CTU</text></>,
    offdelay: <><path d="M0 20H8M40 20H48" /><rect x="8" y="8" width="32" height="24" rx="3" /><text x="24" y="24" text-anchor="middle" class="sm">TOF</text></>,
    compare: <><path d="M0 20H12M36 20H48" /><rect x="12" y="8" width="24" height="24" rx="3" /><text x="24" y="25" text-anchor="middle">&gt;</text></>,
  };
  return <svg class={`block-icon k-${blockKind(b)}`} viewBox="0 0 48 40" aria-hidden="true">{paths[b]}</svg>;
}

const TABS: ManualTab[] = ['blocks', 'machines', 'disasters', 'achievements'];

export function Manual() {
  const tab = manualTab.value;
  return (
    <Page title={t('ui.manual')}>
      <div class="tabs" role="tablist">
        {TABS.map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} class={tab === k ? 'on' : ''} onClick={() => { manualTab.value = k; }}>
            {t(`ui.manualTabs.${k}`)}
          </button>
        ))}
      </div>
      {tab === 'blocks' && <Blocks />}
      {tab === 'machines' && <Machines />}
      {tab === 'disasters' && <Disasters />}
      {tab === 'achievements' && <Achievements />}
    </Page>
  );
}

function Blocks() {
  return (
    <ul class="cards">
      <li class="block-card scan-card">
        <h3><ListOrdered size={22} aria-hidden="true" />{t('ui.scanTitle')}</h3>
        <ol class="scan-steps">
          <li>{t('ui.scan1')}</li>
          <li>{t('ui.scan2')}</li>
          <li>{t('ui.scan3')}</li>
        </ol>
        <p>{t('ui.scanNote')}</p>
      </li>
      {ALL_BLOCKS.map((b) => {
        const lvl = levelTeaching(b);
        const d = dict.value.blocks[b];
        if (!unlocked(lvl.id)) {
          return (
            <li key={b} class="card-locked">
              <BlockIcon b={b} />
              <div><h3>???</h3><p>{t('ui.unlocksAt', { n: levelIndex(lvl.id) + 1, level: dict.value.levels[lvl.id].name })}</p></div>
            </li>
          );
        }
        return (
          <li key={b} class={`block-card k-${blockKind(b)}`}>
            <h3><BlockIcon b={b} />{d.name}</h3>
            <BlockDemo b={b} />
            <p>{d.body}</p>
          </li>
        );
      })}
    </ul>
  );
}

/** a still picture of the machine, drawn by the same code as the level */
function MachinePicture({ id }: { id: LevelId }) {
  const host = useRef<HTMLDivElement>(null);
  const l = lang.value;
  useEffect(() => {
    const lv = LEVELS[levelIndex(id)];
    const groups = new Map(signalsFor(lv).map((s) => [s.id, s.group]));
    const label = (sid: string) => sigText(id, sid, groups.get(sid) ?? 'relay').short;
    const sc = SCENES[id](host.current!, label, dict.peek().levels[id].name);
    const scenario = lv.goals[0].scenarios[0];
    const w = lv.machine.init(scenario);
    const ext = scenario.ext(0);
    sc.render(lv.machine.view(w, ext), { ...newPlc(signalsFor(lv).map((s) => s.id)).sig, ...lv.machine.sense(w, ext) });
    sc.fail(null);
    return () => sc.root.remove();
  }, [id, l]);
  return <div class={`machine-pic stage-${id}`} ref={host} />;
}

function Machines() {
  return (
    <div class="machines">
      {LEVELS.map((l, i) => {
        const d = dict.value.levels[l.id];
        if (!unlocked(l.id)) {
          return <section key={l.id} class="card-locked"><Lock size={20} /><div><h3>???</h3><p>{t('ui.unlocksAt', { n: i + 1, level: '???' })}</p></div></section>;
        }
        const sigs = signalsFor(l);
        const chips = (g: 'input' | 'output') => sigs.filter((s) => s.group === g).map((s) => (
          <span key={s.id} class={`chip k-${g === 'input' ? 'contact' : 'coil'}`}>{sigText(l.id, s.id, s.group).name}</span>
        ));
        return (
          <section key={l.id} class="machine">
            <MachinePicture id={l.id} />
            <div class="machine-info">
              <h3>{d.name}</h3>
              <p>{d.blurb}</p>
              <div class="io"><span class="io-label">{t('ui.inputs')}</span>{chips('input')}</div>
              <div class="io"><span class="io-label">{t('ui.outputs')}</span>{chips('output')}</div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Disasters() {
  const have = new Set(save.value.disasters);
  const total = LEVELS.reduce((n, l) => n + DISASTERS[l.id].length, 0);
  return (
    <div>
      <p class="muted count-line"><Skull size={16} />{t('ui.found', { n: have.size, total })}</p>
      {LEVELS.filter((l) => unlocked(l.id)).map((l) => {
        const fails = dict.value.levels[l.id].fails as Record<string, { headline: string }>;
        return (
          <section key={l.id} class="disaster-group">
            <h3>{dict.value.levels[l.id].name}</h3>
            <ul class="disasters">
              {DISASTERS[l.id].map((code) => {
                const got = have.has(`${l.id}:${code}`);
                return (
                  <li key={code} class={got ? 'got' : ''}>
                    {got ? <Skull size={16} /> : <CircleHelp size={16} class="q" aria-hidden="true" />}
                    <span>{got ? fails[code].headline : t('ui.notFound')}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Achievements() {
  const have = new Set(save.value.achievements);
  const list = Object.entries(dict.value.achievements);
  return (
    <div>
      <p class="muted count-line"><Trophy size={16} />{t('ui.found', { n: have.size, total: list.length })}</p>
      <ul class="entries">
        {list.map(([id, a]) => (
          <li key={id} class={`entry ach${have.has(id) ? ' got' : ''}`}>
            <span class="ach-icon">{have.has(id) ? <Trophy size={22} /> : <Lock size={18} />}</span>
            <div><h3>{a.name}</h3><p>{a.desc}</p></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- settings ----------
export function Settings() {
  const st = save.value.settings;
  const set = (patch: Partial<typeof st>) => updateSave((s) => { Object.assign(s.settings, patch); });
  return (
    <Page title={t('ui.settings')}>
      <div class="settings">
        <Row label={t('ui.lang')}>
          <div class="seg" role="radiogroup" aria-label={t('ui.lang')}>
            {([['en', 'English'], ['fr', 'Français']] as [Lang, string][]).map(([l, label]) => (
              <button key={l} role="radio" aria-checked={lang.value === l} class={lang.value === l ? 'on' : ''} onClick={() => setLang(l)}>{label}</button>
            ))}
          </div>
        </Row>
        <Row label={t('ui.defaultSpeed')}>
          <div class="seg" role="radiogroup" aria-label={t('ui.defaultSpeed')}>
            {([1, 2, 4] as Speed[]).map((s) => (
              <button key={s} role="radio" aria-checked={st.speed === s} class={st.speed === s ? 'on' : ''} onClick={() => set({ speed: s })}>{s}×</button>
            ))}
          </div>
        </Row>
        <Row label={t('ui.sound')}><Toggle on={st.sound} onChange={(v) => { set({ sound: v }); if (v) play('tap'); }} label={t('ui.sound')} /></Row>
        <Row label={t('ui.haptics')}><Toggle on={st.haptics} onChange={(v) => set({ haptics: v })} label={t('ui.haptics')} /></Row>
        <Row label={t('ui.stats')}><Toggle on={st.stats} onChange={(v) => set({ stats: v })} label={t('ui.stats')} /></Row>
        <p class="set-note">{t('ui.statsNote')}</p>
        <button class="remove" onClick={() => {
          confirmAsk.value = {
            text: t('ui.resetProgressConfirm'), yes: t('ui.erase'), danger: true,
            onYes: () => { const keep = save.peek().settings; const f = freshSave(); f.settings = keep; save.value = f; },
          };
        }}>{t('ui.resetProgress')}</button>
        <p class="muted about">{t('ui.about')}</p>
      </div>
    </Page>
  );
}

function Row({ label, children }: { label: string; children: ComponentChildren }) {
  return <div class="set-row"><span>{label}</span>{children}</div>;
}

function Toggle({ on, onChange, label }: { on: boolean; onChange(v: boolean): void; label: string }) {
  return (
    <button class={`toggle-sw${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <span class="knob">{on && <Check size={12} />}</span>
      <span class="sr">{on ? t('ui.on') : t('ui.off')}</span>
    </button>
  );
}
