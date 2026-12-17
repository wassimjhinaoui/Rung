// The ladder editor, drawn as one SVG on a fixed grid so every wire,
// contact and button lands on exact coordinates. It re-renders only when
// the program changes or a signal flips.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { countContacts, rungFlow, type Contact, type Rung as RungT, type Signals } from '../sim/ladder';
import { GOALS, SIGNALS } from '../sim/levels';
import { liveSig, mode, save, updateSave } from '../state';
import { openSheet } from './Sheet';

// ---------- grid ----------
const CW = 56;        // cell width: one contact or one "+" slot
const RH = 60;        // row height
const BRANCH_H = 40;  // the "+ branch" strip under a rung
const RUNG_GAP = 14;
const RAIL_L = 8;     // x of the left power rail
const LEAD = 10;      // wire from rail to the first cell
const HALF = 14;      // half width of a contact symbol (its terminals)
const COIL_R = 15;
const COIL_ROOM = 84; // space for the coil and its label at the right

type Slot =
  | { rung: number; kind: 'row'; row: number; index: number }
  | { rung: number; kind: 'series'; index: number }
  | { rung: number; kind: 'newRow' };
type ContactSlot = Exclude<Slot, { kind: 'newRow' }>;

// ---------- editing ----------
function mutate(fn: (rungs: RungT[]) => void) {
  updateSave((s) => {
    fn(s.program);
    for (const r of s.program) r.rows = r.rows.filter((row, i) => i === 0 || row.length);
  });
}

function addAt(slot: Slot) {
  openSheet({
    title: 'Add a contact',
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
    title: 'Change contact',
    current,
    onPick: (c) => mutate((p) => { list(p)[slot.index] = c; }),
    onRemove: () => mutate((p) => { list(p).splice(slot.index, 1); }),
  });
}

// ---------- layout ----------
interface Layout {
  rows: number;
  /** x where parallel rows join */
  joinX: number;
  seriesSlots: number;
  showSeriesAdd: boolean;
  /** width the rung needs before the coil */
  needed: number;
  height: number;
}

function layout(r: RungT): Layout {
  const branchCols = Math.max(...r.rows.map((row) => row.length + 1));
  const joinX = RAIL_L + LEAD + CW * branchCols;
  const showSeriesAdd = r.rows.length > 1 || r.series.length > 0;
  const seriesSlots = r.series.length + (showSeriesAdd ? 1 : 0);
  return {
    rows: r.rows.length,
    joinX,
    seriesSlots,
    showSeriesAdd,
    needed: joinX + CW * seriesSlots + COIL_ROOM,
    height: RH * r.rows.length + BRANCH_H,
  };
}

// ---------- component ----------
export function Ladder() {
  const program = save.value.program;
  const sig = liveSig.value;
  const locked = mode.value === 'run';
  const host = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(340);

  useEffect(() => {
    // clientWidth minus the screen's side padding (6px each side)
    const ro = new ResizeObserver(() => setAvail(host.current!.clientWidth - 12));
    ro.observe(host.current!);
    return () => ro.disconnect();
  }, []);

  const count = countContacts(program);
  const layouts = program.map(layout);
  const width = Math.max(avail, ...layouts.map((l) => l.needed));
  const railR = width - 8;
  const coilX = railR - 46;
  let y = 6;
  const tops = layouts.map((l) => { const t = y; y += l.height + RUNG_GAP; return t; });
  const height = y - RUNG_GAP + 6;

  return (
    <main class={`editor${sig ? ' running' : ''}${locked ? ' locked' : ''}`} aria-label="Ladder">
      <div class="screen-head">
        <span class={`status status-${mode.value}`}>
          <span class="status-led" />
          {mode.value === 'run' ? 'Running tests' : mode.value === 'drive' ? 'Test drive' : 'Editing'}
        </span>
        <span class="readout">
          {count} contact{count === 1 ? '' : 's'}<span class="par">best {GOALS[save.value.goal].par}</span>
        </span>
      </div>
      <div class="screen" ref={host}>
        <svg class="ladder" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <line class={`rail${sig ? ' live' : ''}`} x1={RAIL_L} y1={0} x2={RAIL_L} y2={height} />
          <line class="rail" x1={railR} y1={0} x2={railR} y2={height} />
          {program.map((r, ri) => (
            <Rung key={ri} rung={r} ri={ri} top={tops[ri]} l={layouts[ri]} coilX={coilX} railR={railR} sig={sig} locked={locked} />
          ))}
        </svg>
      </div>
    </main>
  );
}

interface RungProps {
  rung: RungT; ri: number; top: number; l: Layout; coilX: number; railR: number;
  sig: Signals | null; locked: boolean;
}

function Rung({ rung, ri, top, l, coilX, railR, sig, locked }: RungProps) {
  const flow = sig ? rungFlow(rung, sig) : null;
  const run = !!sig;
  const rowY = (i: number) => top + RH * (i + 0.5);
  const cellX = (j: number) => RAIL_L + LEAD + CW * (j + 0.5);
  const y0 = rowY(0);
  const out: JSX.Element[] = [];
  const wire = (x1: number, x2: number, y: number, live: boolean, key: string, dashed = false) =>
    out.push(<line key={key} class={`wire${live ? ' live' : ''}${dashed ? ' open' : ''}`} x1={x1} y1={y} x2={x2} y2={y} />);

  const empty = rung.rows.every((r) => !r.length) && !rung.series.length;

  // parallel rows
  rung.rows.forEach((row, i) => {
    const y = rowY(i);
    const rf = flow?.rows[i] ?? [];
    if (!row.length) {
      wire(RAIL_L, l.joinX, y, false, `r${i}`, true);
    } else {
      let x = RAIL_L;
      let live = run;
      row.forEach((_, j) => {
        wire(x, cellX(j) - HALF, y, live, `r${i}w${j}`);
        x = cellX(j) + HALF;
        live = !!rf[j];
      });
      wire(x, l.joinX, y, live, `r${i}end`);
    }
    if (i > 0) {
      // branch ends: join the rail on the left is implicit; join on the right
      out.push(<line key={`j${i}`} class={`wire${flow?.join ? ' live' : ''}`} x1={l.joinX} y1={rowY(i - 1)} x2={l.joinX} y2={y} />);
    }
    row.forEach((c, j) => out.push(
      <ContactSym key={`r${i}c${j}`} c={c} x={cellX(j)} y={y} sig={sig}
        powered={run && (j === 0 || !!rf[j - 1])} passes={!!rf[j]} locked={locked}
        onTap={() => editAt({ rung: ri, kind: 'row', row: i, index: j }, c)} />,
    ));
    out.push(
      <AddSlot key={`r${i}add`} x={cellX(row.length)} y={y} hidden={locked}
        label={`Add a contact to ${i === 0 ? 'the rung' : `branch ${i + 1}`} of ${SIGNALS[rung.coil].name}`}
        onTap={() => addAt({ rung: ri, kind: 'row', row: i, index: row.length })} />,
    );
  });

  if (empty && !locked) {
    out.push(<text key="hint" class="hint" x={cellX(1) - CW / 2 + 6} y={y0 - 12}>tap + to add a contact</text>);
  }

  // series part, from the join to the coil
  const sx = (k: number) => l.joinX + CW * (k + 0.5);
  let x = l.joinX;
  let live = !!flow?.join;
  rung.series.forEach((c, k) => {
    wire(x, sx(k) - HALF, y0, live, `s${k}w`);
    out.push(
      <ContactSym key={`s${k}`} c={c} x={sx(k)} y={y0} sig={sig}
        powered={live} passes={!!flow?.series[k]} locked={locked}
        onTap={() => editAt({ rung: ri, kind: 'series', index: k }, c)} />,
    );
    x = sx(k) + HALF;
    live = !!flow?.series[k];
  });
  wire(x, coilX - COIL_R, y0, !!flow?.coil, 'tocoil');
  if (l.showSeriesAdd) {
    out.push(
      <AddSlot key="sadd" x={sx(rung.series.length)} y={y0} hidden={locked}
        label={`Add a contact after the branches of ${SIGNALS[rung.coil].name}`}
        onTap={() => addAt({ rung: ri, kind: 'series', index: rung.series.length })} />,
    );
  }

  // coil and the wire to the right rail
  wire(coilX + COIL_R, railR, y0, !!flow?.coil, 'fromcoil');
  out.push(
    <g key="coil" class={`coil${flow?.coil ? ' on' : ''}`}>
      <circle cx={coilX} cy={y0} r={COIL_R} />
      <text x={coilX} y={y0 + COIL_R + 15} text-anchor="middle">{SIGNALS[rung.coil].name}</text>
    </g>,
  );

  // "+ branch": a dashed stub under the rung
  const by = top + RH * l.rows + BRANCH_H / 2 - 4;
  if (!locked) {
    out.push(
      <g key="branch" class="tap branch" role="button" tabIndex={0} aria-label={`Add a parallel branch to ${SIGNALS[rung.coil].name}`}
        onClick={() => addAt({ rung: ri, kind: 'newRow' })} onKeyDown={keyTap(() => addAt({ rung: ri, kind: 'newRow' }))}>
        <rect class="hit" x={RAIL_L} y={by - BRANCH_H / 2} width={150} height={BRANCH_H} />
        <line class="wire open" x1={RAIL_L} y1={by} x2={RAIL_L + LEAD + 18} y2={by} />
        <text x={RAIL_L + LEAD + 26} y={by + 4.5}>+ branch</text>
      </g>,
    );
  }

  return <g class="rung" aria-label={`Rung ${ri + 1}: ${SIGNALS[rung.coil].name}`}>{out}</g>;
}

const keyTap = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); }
};

function ContactSym({ c, x, y, sig, powered, passes, locked, onTap }: {
  c: Contact; x: number; y: number; sig: Signals | null; powered: boolean; passes: boolean; locked: boolean; onTap(): void;
}) {
  const conducting = !!sig && sig[c.sig] !== c.nc;
  const label = `${c.nc ? 'Not ' : ''}${SIGNALS[c.sig].name}`;
  return (
    <g class={`contact tap${conducting ? ' conducting' : ''}`} role="button" tabIndex={locked ? -1 : 0} aria-label={label}
      aria-disabled={locked} onClick={locked ? undefined : onTap} onKeyDown={locked ? undefined : keyTap(onTap)}>
      <rect class="hit" x={x - CW / 2} y={y - RH / 2} width={CW} height={RH} />
      <rect class="focus-ring" x={x - CW / 2 + 3} y={y - 20} width={CW - 6} height={RH - 8} rx={6} />
      <line class={`wire${powered ? ' live' : ''}`} x1={x - HALF} y1={y} x2={x - 6} y2={y} />
      <line class={`wire${passes ? ' live' : ''}`} x1={x + 6} y1={y} x2={x + HALF} y2={y} />
      <path class="plate" d={`M${x - 6} ${y - 11}V${y + 11}M${x + 6} ${y - 11}V${y + 11}`} />
      {c.nc && <path class="plate" d={`M${x - 10} ${y + 10}L${x + 10} ${y - 10}`} />}
      <text x={x} y={y + 25} text-anchor="middle">{SIGNALS[c.sig].short}</text>
    </g>
  );
}

function AddSlot({ x, y, hidden, label, onTap }: { x: number; y: number; hidden: boolean; label: string; onTap(): void }) {
  if (hidden) return null;
  return (
    <g class="add tap" role="button" tabIndex={0} aria-label={label} onClick={onTap} onKeyDown={keyTap(onTap)}>
      <rect class="hit" x={x - CW / 2} y={y - RH / 2} width={CW} height={RH} />
      <circle cx={x} cy={y} r={15} />
      <path d={`M${x - 6} ${y}H${x + 6}M${x} ${y - 6}V${y + 6}`} />
    </g>
  );
}
