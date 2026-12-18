// The ladder editor, drawn as one SVG on a fixed grid so every wire,
// contact and button lands on exact coordinates. It re-renders only when
// the program changes or a live value flips.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { Code, Share2, Trash2, Undo2 } from 'lucide-preact';
import { contactPasses, contactToken, countContacts, rungFlow, type Coil, type Contact, type Rung as RungT } from '../sim/ladder';
import { signalsFor, type SignalGroup } from '../sim/levels';
import { confirmAsk, goal, job, level, levelSave, live, mode, rememberLadder, sandbox, toast, undoKey, undoLadder, undoStack, updateLevel, type Live } from '../state';
import { sigText, t } from '../i18n';
import { clearLadder, award } from '../runner';
import { encode } from '../share';
import { track } from '../stats';
import { play } from '../feedback';
import { openCodeSheet, openCoilSheet, openSheet } from './Sheet';
import { toStructuredText } from '../sim/st';
import { CoachBanner, coachStep } from './Coach';

// ---------- grid ----------
export const CW = 56;        // cell width: one contact or one "+" slot
export const RH = 60;        // row height
const BRANCH_H = 40;  // the "+ branch" strip under a rung
const RUNG_GAP = 14;
export const RAIL_L = 8;     // x of the left power rail
const LEAD = 10;      // wire from rail to the first cell
const HALF = 14;      // half width of a contact symbol (its terminals)
const COIL_R = 15;
const BOX_W = 44;     // timer and counter boxes
const COIL_ROOM = 88; // space for the coil and its label at the right
const ADD_RUNG_H = 48;

type Slot =
  | { rung: number; kind: 'row'; row: number; index: number }
  | { rung: number; kind: 'series'; index: number }
  | { rung: number; kind: 'newRow' };
type ContactSlot = Exclude<Slot, { kind: 'newRow' }>;

// ---------- editing ----------
function mutate(fn: (rungs: RungT[]) => void) {
  rememberLadder();
  updateLevel((s) => {
    fn(s.program);
    for (const r of s.program) r.rows = r.rows.filter((row, i) => i === 0 || row.length);
  });
  play('place');
}

function addAt(slot: Slot) {
  openSheet({
    title: t('ui.addContact'),
    current: null,
    onPick: (c) => mutate((p) => {
      const r = p[slot.rung];
      if (slot.kind === 'newRow') r.rows.push([c]);
      else if (slot.kind === 'row') r.rows[slot.row].splice(slot.index, 0, c);
      else r.series.splice(slot.index, 0, c);
    }),
  });
}

function editAt(slot: ContactSlot, current: Contact) {
  const list = (p: RungT[]) => (slot.kind === 'row' ? p[slot.rung].rows[slot.row] : p[slot.rung].series);
  openSheet({
    title: t('ui.changeContact'),
    current,
    onPick: (c) => mutate((p) => { list(p)[slot.index] = c; }),
    onRemove: () => mutate((p) => { list(p).splice(slot.index, 1); }),
  });
}

function editCoil(ri: number, current: Coil, canRemove: boolean) {
  openCoilSheet({
    title: t('ui.changeCoil'),
    current,
    onPick: (c) => mutate((p) => { p[ri].coil = c; }),
    onRemove: canRemove ? () => mutate((p) => { p.splice(ri, 1); }) : undefined,
    // the PLC solves rungs top to bottom, so order can matter
    onMove: {
      up: ri > 0 ? () => mutate((p) => { [p[ri - 1], p[ri]] = [p[ri], p[ri - 1]]; }) : undefined,
      down: ri < levelSave.peek().program.length - 1 ? () => mutate((p) => { [p[ri + 1], p[ri]] = [p[ri], p[ri + 1]]; }) : undefined,
    },
  });
}

function addRung() {
  openCoilSheet({
    title: t('ui.newRung'),
    current: null,
    onPick: (c) => mutate((p) => { p.push({ coil: c, rows: [[]], series: [] }); }),
  });
}

function showCode() {
  const l = level.peek();
  const groups = new Map(signalsFor(l).map((s) => [s.id, s.group]));
  const io = [...l.machine.inputs, ...l.machine.outputs].map((id) => ({
    id, name: sigText(l.id, id, groups.get(id)!).name, dir: groups.get(id) === 'input' ? 'in' as const : 'out' as const,
  }));
  const analog = (l.machine.analog ?? []).map((a) => ({ id: a.id, name: sigText(l.id, a.id, 'analog').name }));
  const code = toStructuredText(levelSave.peek().program, { timers: l.timers, counters: l.counters, relays: l.relays, io, analog });
  openCodeSheet(t('ui.codeTitle'), code);
  track('code', { level: l.id });
}

async function share() {
  const url = location.href.split('#')[0] + encode(level.peek().id, levelSave.peek().program);
  try {
    if (navigator.share) await navigator.share({ title: 'Rung', url });
    else { await navigator.clipboard.writeText(url); toast({ title: t('ui.shared'), text: url, icon: 'link' }); }
    award('sharer');
    track('share', { level: level.peek().id });
  } catch { /* cancelled */ }
}

// ---------- layout ----------
export interface Layout { rows: number; joinX: number; showSeriesAdd: boolean; needed: number; height: number }

export function layout(r: RungT): Layout {
  const branchCols = Math.max(...r.rows.map((row) => row.length + 1));
  const joinX = RAIL_L + LEAD + CW * branchCols;
  const showSeriesAdd = r.rows.length > 1 || r.series.length > 0;
  const seriesSlots = r.series.length + (showSeriesAdd ? 1 : 0);
  return {
    rows: r.rows.length,
    joinX,
    showSeriesAdd,
    needed: joinX + CW * seriesSlots + COIL_ROOM,
    height: RH * r.rows.length + BRANCH_H,
  };
}

const keyTap = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); }
};

// ---------- component ----------
export function Ladder() {
  const lv = level.value;
  const ls = levelSave.value;
  const program = ls.program;
  const lv_ = live.value;
  const m = mode.value;
  const locked = m === 'run';
  const host = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(340);

  useEffect(() => {
    // Ctrl+Z / Cmd+Z undoes the last change while editing
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && mode.peek() === 'edit'
        && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); undoLadder(); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    // clientWidth minus the screen's side padding (6px each side)
    const ro = new ResizeObserver(() => setAvail(host.current!.clientWidth - 12));
    ro.observe(host.current!);
    return () => ro.disconnect();
  }, []);

  const groups = new Map(signalsFor(lv).map((s) => [s.id, s.group]));
  const name = (id: string) => sigText(lv.id, id, groups.get(id) ?? 'relay');

  const count = countContacts(program);
  const layouts = program.map(layout);
  // bigger screens draw the same grid larger, so blocks stay easy to hit and read
  const zoom = Math.min(1.4, Math.max(1, avail / 440));
  const width = Math.max(avail / zoom, ...layouts.map((l) => l.needed));
  const railR = width - 8;
  const coilX = railR - 50;
  let y = 6;
  const tops = layouts.map((l) => { const top = y; y += l.height + RUNG_GAP; return top; });
  const rungsEnd = y - RUNG_GAP;
  const height = rungsEnd + (locked ? 6 : ADD_RUNG_H + 6);

  return (
    <main class={`editor${lv_ ? ' running' : ''}${locked ? ' locked' : ''}`} aria-label="Ladder">
      <div class="screen-head">
        <span class={`status status-${m}`}>
          <span class="status-led" />
          <span class="status-text">{m === 'run' ? t('ui.running') : m === 'drive' ? t('ui.testDrive') : t('ui.editing')}</span>
        </span>
        <span class="readout">
          {count === 1 ? t('ui.contact1') : t('ui.contacts', { n: count })}
          {!sandbox.value && <span class="par">{t('ui.best', { n: goal.value.par })}</span>}
        </span>
        {m === 'edit' && (
          <span class="head-tools">
            <button class="icon-btn" aria-label={t('ui.undo')} title={t('ui.undo')}
              disabled={!undoStack.value[undoKey()]?.length} onClick={() => { undoLadder(); play('tap'); }}>
              <Undo2 size={18} />
            </button>
            <button class="icon-btn" aria-label={t('ui.showCode')} title={t('ui.showCode')} onClick={showCode}><Code size={18} /></button>
            {!sandbox.value && !job.value && <button class="icon-btn" aria-label={t('ui.share')} title={t('ui.share')} onClick={share}><Share2 size={18} /></button>}
            <button class="icon-btn" aria-label={t('ui.resetLadder')} title={t('ui.resetLadder')}
              onClick={() => { confirmAsk.value = { text: t('ui.resetLadderConfirm'), yes: t('ui.resetLadder'), danger: true, onYes: clearLadder }; }}>
              <Trash2 size={18} />
            </button>
          </span>
        )}
      </div>
      <CoachBanner />
      <div class="screen" ref={host}>
        <svg class="ladder" width={Math.floor(width * zoom)} height={Math.ceil(height * zoom)} viewBox={`0 0 ${width} ${height}`}>
          <line class={`rail${lv_ ? ' live' : ''}`} x1={RAIL_L} y1={0} x2={RAIL_L} y2={rungsEnd + 6} />
          <line class="rail" x1={railR} y1={0} x2={railR} y2={rungsEnd + 6} />
          {program.map((r, ri) => (
            <Rung key={ri} rung={r} ri={ri} top={tops[ri]} l={layouts[ri]} coilX={coilX} railR={railR}
              live={lv_} locked={locked} name={name} canRemove={program.length > 1} />
          ))}
          {!locked && (
            <g class="tap add-rung" role="button" tabindex={0} aria-label={t('ui.addRung')} onClick={addRung} onKeyDown={keyTap(addRung)}>
              <rect class="hit" x={RAIL_L} y={rungsEnd + 4} width={railR - RAIL_L} height={ADD_RUNG_H - 8} />
              <rect class="frame" x={RAIL_L + 6} y={rungsEnd + 8} width={railR - RAIL_L - 12} height={ADD_RUNG_H - 16} rx={6} />
              <text x={(RAIL_L + railR) / 2} y={rungsEnd + 8 + (ADD_RUNG_H - 16) / 2 + 4.5} text-anchor="middle">{t('ui.addRung')}</text>
            </g>
          )}
        </svg>
      </div>
    </main>
  );
}

interface RungProps {
  rung: RungT; ri: number; top: number; l: Layout; coilX: number; railR: number;
  live: Live | null; locked: boolean; name: (id: string) => { name: string; short: string }; canRemove: boolean;
  /** parts to point out, for hint diagrams: "!TOP", "^NEXT", "coil:set" */
  fix?: string[];
}

/** "!TOP" for a normally closed TOP contact, as in parseRung */
export { contactToken };

export function Rung({ rung, ri, top, l, coilX, railR, live: lv, locked, name, canRemove, fix }: RungProps) {
  const flow = lv ? rungFlow(rung, lv.sig, lv.prev, lv.num) : null;
  const run = !!lv;
  const rowY = (i: number) => top + RH * (i + 0.5);
  const cellX = (j: number) => RAIL_L + LEAD + CW * (j + 0.5);
  const y0 = rowY(0);
  const out: JSX.Element[] = [];
  const wire = (x1: number, x2: number, y: number, on: boolean, key: string, dashed = false) =>
    out.push(<line key={key} class={`wire${on ? ' live' : ''}${dashed ? ' open' : ''}`} x1={x1} y1={y} x2={x2} y2={y} />);
  const coilName = name(rung.coil.target).name;

  const empty = rung.rows.every((r) => !r.length) && !rung.series.length;

  rung.rows.forEach((row, i) => {
    const y = rowY(i);
    const rf = flow?.rows[i] ?? [];
    if (!row.length) {
      wire(RAIL_L, l.joinX, y, false, `r${i}`, true);
    } else {
      let x = RAIL_L;
      let on = run;
      row.forEach((_, j) => {
        wire(x, cellX(j) - HALF, y, on, `r${i}w${j}`);
        x = cellX(j) + HALF;
        on = !!rf[j];
      });
      wire(x, l.joinX, y, on, `r${i}end`);
    }
    if (i > 0) {
      out.push(<line key={`j${i}`} class={`wire${flow?.join ? ' live' : ''}`} x1={l.joinX} y1={rowY(i - 1)} x2={l.joinX} y2={y} />);
    }
    row.forEach((c, j) => out.push(
      <ContactSym key={`r${i}c${j}`} c={c} x={cellX(j)} y={y} live={lv} label={name(c.sig)} fix={!!fix?.includes(contactToken(c))}
        powered={run && (j === 0 || !!rf[j - 1])} passes={!!rf[j]} locked={locked}
        onTap={() => editAt({ rung: ri, kind: 'row', row: i, index: j }, c)} />,
    ));
    out.push(
      <AddSlot key={`r${i}add`} x={cellX(row.length)} y={y} hidden={locked}
        beckon={coachStep.value === 0 && ri === 0 && i === 0}
        label={`${t('ui.addContact')}: ${coilName}`}
        onTap={() => addAt({ rung: ri, kind: 'row', row: i, index: row.length })} />,
    );
  });

  if (empty && !locked && ri === 0 && coachStep.value < 0) {
    out.push(<text key="hint" class="hint" x={cellX(1) - CW / 2 + 6} y={y0 - 12}>{t('ui.tapToAdd')}</text>);
  }

  const sx = (k: number) => l.joinX + CW * (k + 0.5);
  let x = l.joinX;
  let on = !!flow?.join;
  rung.series.forEach((c, k) => {
    wire(x, sx(k) - HALF, y0, on, `s${k}w`);
    out.push(
      <ContactSym key={`s${k}`} c={c} x={sx(k)} y={y0} live={lv} label={name(c.sig)} fix={!!fix?.includes(contactToken(c))}
        powered={on} passes={!!flow?.series[k]} locked={locked}
        onTap={() => editAt({ rung: ri, kind: 'series', index: k }, c)} />,
    );
    x = sx(k) + HALF;
    on = !!flow?.series[k];
  });
  const box = rung.coil.kind === 'ton' || rung.coil.kind === 'tof' || rung.coil.kind === 'ctu';
  const coilL = box ? coilX - BOX_W / 2 : coilX - COIL_R;
  const coilRt = box ? coilX + BOX_W / 2 : coilX + COIL_R;
  wire(x, coilL, y0, !!flow?.coil, 'tocoil');
  if (l.showSeriesAdd) {
    out.push(
      <AddSlot key="sadd" x={sx(rung.series.length)} y={y0} hidden={locked}
        label={`${t('ui.addContact')}: ${coilName}`}
        onTap={() => addAt({ rung: ri, kind: 'series', index: rung.series.length })} />,
    );
  }
  wire(coilRt, railR, y0, !!flow?.coil, 'fromcoil');
  out.push(
    <CoilSym key="coil" coil={rung.coil} x={coilX} y={y0} fix={!!fix?.includes(`coil:${rung.coil.kind}`)} on={!!flow?.coil} done={!!lv?.sig[rung.coil.target]}
      live={lv} label={name(rung.coil.target).short} locked={locked} onTap={() => editCoil(ri, rung.coil, canRemove)} />,
  );

  const by = top + RH * l.rows + BRANCH_H / 2 - 4;
  if (!locked) {
    const add = () => addAt({ rung: ri, kind: 'newRow' });
    out.push(
      <g key="branch" class="tap branch" role="button" tabindex={0} aria-label={`${t('ui.addBranch')}: ${coilName}`}
        onClick={add} onKeyDown={keyTap(add)}>
        <rect class="hit" x={RAIL_L} y={by - BRANCH_H / 2} width={150} height={BRANCH_H} />
        <line class="wire open" x1={RAIL_L} y1={by} x2={RAIL_L + LEAD + 18} y2={by} />
        <text x={RAIL_L + LEAD + 26} y={by + 4.5}>{t('ui.addBranch')}</text>
      </g>,
    );
  }

  return <g class="rung" aria-label={`${ri + 1}: ${coilName}`}>{out}</g>;
}

/** 8, 6.5, -2.5: no trailing zeros */
const fmtNum = (v: number) => String(Math.round(v * 10) / 10);

function ContactSym({ c, x, y, live: lv, label, powered, passes, locked, onTap, fix }: {
  c: Contact; x: number; y: number; live: Live | null; label: { name: string; short: string };
  powered: boolean; passes: boolean; locked: boolean; onTap(): void; fix?: boolean;
}) {
  if (c.sig === '_') {
    // "whatever you already have here", in hint diagrams
    return (
      <g class="contact ghost" aria-hidden="true">
        <rect class="ghost-chip" x={x - HALF - 2} y={y - 14} width={HALF * 2 + 4} height={28} rx={5} />
        <text class="ghost-dots" x={x} y={y + 5} text-anchor="middle">…</text>
      </g>
    );
  }
  const conducting = !!lv && contactPasses(c, lv.sig, lv.prev, lv.num);
  const cmp = c.kind === 'gt' || c.kind === 'lt';
  const aria = cmp ? `${label.name} ${c.kind === 'gt' ? '>' : '<'} ${c.value}` : `${t(`contactKinds.${c.kind}`)}: ${label.name}`;
  const reading = cmp && lv?.num ? lv.num[c.sig] : undefined;
  return (
    <g class={`contact tap${conducting ? ' conducting' : ''}${fix ? ' fix' : ''}`} role="button" tabindex={locked ? -1 : 0} aria-label={aria}
      aria-disabled={locked} onClick={locked ? undefined : onTap} onKeyDown={locked ? undefined : keyTap(onTap)}>
      <rect class="hit" x={x - CW / 2} y={y - RH / 2} width={CW} height={RH} />
      <rect class="focus-ring" x={x - CW / 2 + 3} y={y - 20} width={CW - 6} height={RH - 8} rx={6} />
      {fix && <rect class="fix-ring" x={x - CW / 2 + 2} y={y - 22} width={CW - 4} height={RH - 4} rx={8} />}
      <rect class="chip-edge" x={x - HALF} y={y - 13} width={HALF * 2} height={29} rx={5} />
      <rect class="chip-face" x={x - HALF} y={y - 15} width={HALF * 2} height={28} rx={5} />
      {cmp ? (
        <>
          <text class="cmp-val" x={x} y={y + 4} text-anchor="middle">{c.kind === 'gt' ? '>' : '<'}{fmtNum(c.value ?? 0)}</text>
          {reading !== undefined && <text class="cmp-read" x={x} y={y - 20} text-anchor="middle">{reading.toFixed(1)}</text>}
        </>
      ) : (
        <>
          <line class={`lead${powered ? ' live' : ''}`} x1={x - HALF + 3} y1={y} x2={x - 6} y2={y} />
          <line class={`lead${passes ? ' live' : ''}`} x1={x + 6} y1={y} x2={x + HALF - 3} y2={y} />
          <path class="plate" d={`M${x - 6} ${y - 9}V${y + 8}M${x + 6} ${y - 9}V${y + 8}`} />
        </>
      )}
      {c.kind === 'nc' && <path class="plate" d={`M${x - 9} ${y + 7}L${x + 9} ${y - 8}`} />}
      {c.kind === 'rise' && <path class="plate thin" d={`M${x} ${y + 7}V${y - 7}M${x - 3.5} ${y - 3}L${x} ${y - 7}L${x + 3.5} ${y - 3}`} />}
      <text class="label" x={x} y={y + 29} text-anchor="middle">{label.short}</text>
    </g>
  );
}

const COIL_LETTER: Partial<Record<Coil['kind'], string>> = { set: 'S', reset: 'R' };

function CoilSym({ coil, x, y, on, done, live: lv, label, locked, onTap, fix }: {
  coil: Coil; x: number; y: number; on: boolean; done: boolean; live: Live | null; label: string; locked: boolean; onTap(): void; fix?: boolean;
}) {
  const box = coil.kind === 'ton' || coil.kind === 'tof' || coil.kind === 'ctu';
  let readout = '';
  if (coil.kind === 'tof') readout = lv && done && !on ? `${(lv.acc[coil.target] ?? 0).toFixed(1)}/${coil.preset}s` : `${coil.preset}s`;
  if (coil.kind === 'ton') readout = lv ? `${(lv.acc[coil.target] ?? 0).toFixed(1)}/${coil.preset}s` : `${coil.preset}s`;
  if (coil.kind === 'ctu') readout = lv ? `${lv.count[coil.target] ?? 0}/${coil.preset}` : `= ${coil.preset}`;
  const lit = box ? done : coil.kind === 'out' ? on : on;
  return (
    <g class={`coil tap ${coil.kind}${lit ? ' on' : ''}${(coil.kind === 'tof' ? done && !on : box && on) ? ' timing' : ''}`} role="button" tabindex={locked ? -1 : 0}
      aria-label={`${t(`coils.${coil.kind}`)}: ${label}`} aria-disabled={locked}
      onClick={locked ? undefined : onTap} onKeyDown={locked ? undefined : keyTap(onTap)}>
      <rect class="hit" x={x - 40} y={y - RH / 2} width={80} height={RH} />
      <rect class="focus-ring" x={x - 38} y={y - 26} width={76} height={RH - 4} rx={6} />
      {fix && <rect class="fix-ring" x={x - 34} y={y - 24} width={68} height={RH + 2} rx={8} />}
      {box ? (
        <>
          <rect class="shape-edge" x={x - BOX_W / 2} y={y - 13} width={BOX_W} height={32} rx={6} />
          <rect class="shape" x={x - BOX_W / 2} y={y - 16} width={BOX_W} height={32} rx={6} />
          <text class="kind" x={x} y={y - 3} text-anchor="middle">{coil.kind.toUpperCase()}</text>
          <text class="val" x={x} y={y + 10} text-anchor="middle">{readout}</text>
        </>
      ) : (
        <>
          <circle class="shape-edge" cx={x} cy={y + 3} r={COIL_R} />
          <circle class="shape" cx={x} cy={y} r={COIL_R} />
          {COIL_LETTER[coil.kind] && <text class="kind" x={x} y={y + 4.5} text-anchor="middle">{COIL_LETTER[coil.kind]}</text>}
        </>
      )}
      <text class="name" x={x} y={y + (box ? 33 : COIL_R + 17)} text-anchor="middle">{label}</text>
    </g>
  );
}

function AddSlot({ x, y, hidden, label, onTap, beckon }: {
  x: number; y: number; hidden: boolean; label: string; onTap(): void; beckon?: boolean;
}) {
  if (hidden) return null;
  return (
    <g class={`add tap${beckon ? ' coach-target' : ''}`} role="button" tabindex={0} aria-label={label} onClick={onTap} onKeyDown={keyTap(onTap)}>
      <rect class="hit" x={x - CW / 2} y={y - RH / 2} width={CW} height={RH} />
      <circle cx={x} cy={y} r={15} />
      <path d={`M${x - 6} ${y}H${x + 6}M${x} ${y - 6}V${y + 6}`} />
    </g>
  );
}

export type { SignalGroup };
