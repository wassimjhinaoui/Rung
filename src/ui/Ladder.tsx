// The ladder editor: two power rails with rungs between them.
// It re-renders only when the program changes or a signal flips.
import { rungFlow, type Contact, type Rung as RungT, type Signals } from '../sim/ladder';
import { SIGNALS } from '../sim/levels';
import { liveSig, mode, save, updateSave } from '../state';
import { openSheet } from './Sheet';

type Slot =
  | { rung: number; kind: 'row'; row: number; index: number }
  | { rung: number; kind: 'series'; index: number }
  | { rung: number; kind: 'newRow' };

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

function editAt(slot: Exclude<Slot, { kind: 'newRow' }>, current: Contact) {
  const list = (p: RungT[]) => (slot.kind === 'row' ? p[slot.rung].rows[slot.row] : p[slot.rung].series);
  openSheet({
    title: 'Change contact',
    current,
    onPick: (c) => mutate((p) => { list(p)[slot.index] = c; }),
    onRemove: () => mutate((p) => { list(p).splice(slot.index, 1); }),
  });
}

export function Ladder() {
  const program = save.value.program;
  const sig = liveSig.value;
  const locked = mode.value === 'run';
  return (
    <main class={`editor${sig ? ' running' : ''}`} aria-label="Ladder">
      <div class="ladder">
        {program.map((r, ri) => <Rung key={ri} rung={r} ri={ri} sig={sig} locked={locked} />)}
      </div>
    </main>
  );
}

const Symbol = ({ nc }: { nc: boolean }) => (
  <svg viewBox="0 0 40 28" aria-hidden="true">
    <path class="win" d="M0 14H14" />
    <path class="wout" d="M26 14H40" />
    <path class="plate" d="M14 4V24M26 4V24" />
    {nc && <path class="plate slash" d="M11 24L29 4" />}
  </svg>
);

function Rung({ rung, ri, sig, locked }: { rung: RungT; ri: number; sig: Signals | null; locked: boolean }) {
  const flow = sig ? rungFlow(rung, sig) : null;
  const name = SIGNALS[rung.coil].name;

  const cell = (c: Contact, i: number, powered: boolean, passes: boolean, slot: Exclude<Slot, { kind: 'newRow' }>) => (
    <button
      key={i}
      class={[
        'contact',
        powered && 'powered',
        passes && powered && 'passes',
        sig && sig[c.sig] !== c.nc && 'closed',
      ].filter(Boolean).join(' ')}
      aria-label={`${c.nc ? 'Not ' : ''}${SIGNALS[c.sig].name}`}
      disabled={locked}
      onClick={() => editAt(slot, c)}
    >
      <Symbol nc={c.nc} />
      <span class="contact-name">{SIGNALS[c.sig].name}</span>
    </button>
  );

  const add = (slot: Slot, label: string) => (
    <button class="add" aria-label={label} disabled={locked} onClick={() => addAt(slot)}>+</button>
  );

  return (
    <section class="rung" aria-label={`Rung ${ri + 1}: ${name}`}>
      <div class={`branches${flow?.join ? ' joined' : ''}`}>
        {rung.rows.map((row, rowi) => {
          const rf = flow?.rows[rowi];
          const through = !!rf && row.length > 0 && rf[row.length - 1];
          return (
            <div key={rowi} class={`row${through ? ' through' : ''}`}>
              {row.map((c, i) => cell(c, i, !!flow && (i === 0 || !!rf![i - 1]), !!rf?.[i], { rung: ri, kind: 'row', row: rowi, index: i }))}
              {!row.length && rowi === 0 && <span class="gap">Tap + to add a contact</span>}
              {add({ rung: ri, kind: 'row', row: rowi, index: row.length }, 'Add contact on this branch')}
            </div>
          );
        })}
        <button class="add-branch" aria-label="Add a parallel branch" disabled={locked} onClick={() => addAt({ rung: ri, kind: 'newRow' })}>
          + branch
        </button>
      </div>
      <div class={`series${flow?.coil ? ' powered' : ''}`}>
        {rung.series.map((c, i) => cell(c, i, !!flow && (i === 0 ? flow.join : flow.series[i - 1]), !!flow?.series[i], { rung: ri, kind: 'series', index: i }))}
        {/* Without branches, the series part is the same wire as row 1: one "+" is enough. */}
        {(rung.rows.length > 1 || rung.series.length > 0) &&
          add({ rung: ri, kind: 'series', index: rung.series.length }, 'Add contact after the branches')}
        <span class="wire-fill" />
      </div>
      <div class={`coil${flow?.coil ? ' on' : ''}`}>
        <span class="coil-sym" />
        <span class="coil-name">{name}</span>
      </div>
    </section>
  );
}
