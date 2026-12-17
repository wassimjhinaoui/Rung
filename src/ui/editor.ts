// The ladder editor: two power rails with rungs between them.
// Pure DOM; it calls back on taps and never changes the program itself.
import { rungFlow, type Contact, type Program, type Signals } from '../sim/ladder';
import { SIGNALS } from '../sim/levels';

export type Slot =
  | { rung: number; kind: 'row'; row: number; index: number }
  | { rung: number; kind: 'series'; index: number }
  | { rung: number; kind: 'newRow' };

export interface EditorOpts {
  program: Program;
  /** live signal values while running; null in edit mode */
  signals: Signals | null;
  locked: boolean;
  onAdd(slot: Slot): void;
  onEdit(slot: Slot, c: Contact): void;
}

function h(tag: string, cls: string, parent?: HTMLElement, text?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

const NO_SYM = '<svg viewBox="0 0 40 28" aria-hidden="true"><path class="win" d="M0 14H14"/><path class="wout" d="M26 14H40"/><path class="plate" d="M14 4V24M26 4V24"/></svg>';
const NC_SYM = '<svg viewBox="0 0 40 28" aria-hidden="true"><path class="win" d="M0 14H14"/><path class="wout" d="M26 14H40"/><path class="plate" d="M14 4V24M26 4V24"/><path class="plate slash" d="M11 24L29 4"/></svg>';

export function contactLabel(c: Contact) {
  return `${c.nc ? 'Not ' : ''}${SIGNALS[c.sig].name}`;
}

export function renderLadder(host: HTMLElement, o: EditorOpts) {
  host.replaceChildren();
  host.classList.toggle('running', !!o.signals);
  const ladder = h('div', 'ladder', host);

  o.program.forEach((rung, ri) => {
    const flow = o.signals ? rungFlow(rung, o.signals) : null;
    const el = h('section', 'rung', ladder);
    el.setAttribute('aria-label', `Rung ${ri + 1}: ${SIGNALS[rung.coil].name}`);

    const branches = h('div', 'branches', el);
    rung.rows.forEach((row, rowi) => {
      const rowEl = h('div', 'row', branches);
      const rowFlow = flow?.rows[rowi];
      rowEl.classList.toggle('live', !!flow);
      if (rowFlow && row.length && rowFlow[row.length - 1]) rowEl.classList.add('through');
      row.forEach((c, i) => {
        const powered = flow ? (i === 0 ? true : rowFlow![i - 1]) : false;
        cell(rowEl, c, powered, !!rowFlow?.[i], { rung: ri, kind: 'row', row: rowi, index: i });
      });
      if (!row.length) h('span', 'gap', rowEl, rowi === 0 ? 'Tap + to add a contact' : '');
      addBtn(rowEl, { rung: ri, kind: 'row', row: rowi, index: row.length }, 'Add contact on this branch');
    });
    const nb = h('button', 'add-branch', branches, '+ branch') as HTMLButtonElement;
    nb.disabled = o.locked;
    nb.setAttribute('aria-label', 'Add a parallel branch');
    nb.onclick = () => o.onAdd({ rung: ri, kind: 'newRow' });

    const series = h('div', 'series', el);
    series.classList.toggle('powered', !!flow?.coil);
    branches.classList.toggle('joined', !!flow?.join);
    rung.series.forEach((c, i) => {
      const powered = flow ? (i === 0 ? flow.join : flow.series[i - 1]) : false;
      cell(series, c, powered, !!flow?.series[i], { rung: ri, kind: 'series', index: i });
    });
    // Without branches, the series part is the same wire as row 1: one "+" is enough.
    if (rung.rows.length > 1 || rung.series.length) {
      addBtn(series, { rung: ri, kind: 'series', index: rung.series.length }, 'Add contact after the branches');
    }
    h('span', 'wire-fill', series);

    const coil = h('div', 'coil', el);
    coil.classList.toggle('on', !!flow?.coil);
    h('span', 'coil-sym', coil);
    h('span', 'coil-name', coil, SIGNALS[rung.coil].name);
  });

  function cell(parent: HTMLElement, c: Contact, powered: boolean, passes: boolean, slot: Slot) {
    const b = h('button', 'contact', parent) as HTMLButtonElement;
    b.innerHTML = c.nc ? NC_SYM : NO_SYM;
    h('span', 'contact-name', b, SIGNALS[c.sig].name);
    b.classList.toggle('nc', c.nc);
    b.classList.toggle('powered', powered);
    b.classList.toggle('passes', passes && powered);
    b.classList.toggle('closed', !!o.signals && o.signals[c.sig] !== c.nc);
    b.setAttribute('aria-label', contactLabel(c));
    b.disabled = o.locked;
    b.onclick = () => o.onEdit(slot, c);
  }

  function addBtn(parent: HTMLElement, slot: Slot, label: string) {
    const b = h('button', 'add', parent, '+') as HTMLButtonElement;
    b.setAttribute('aria-label', label);
    b.disabled = o.locked;
    b.onclick = () => o.onAdd(slot);
  }
}
