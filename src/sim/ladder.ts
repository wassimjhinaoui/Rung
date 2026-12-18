// Ladder logic PLC: pure functions, no DOM.
// A rung drives one coil. Its logic is: (row 1 OR row 2 OR ...) AND series.
// Each row and the series are contacts in series (AND).

export type SignalId = string;
export type Signals = Record<SignalId, boolean>;
/** analog inputs, such as a pressure in bar */
export type Nums = Record<SignalId, number>;

/** no = normally open, nc = normally closed, rise = passes for one scan when the signal turns on,
 *  gt / lt = compare: passes while an analog value is above / below `value` */
export type ContactKind = 'no' | 'nc' | 'rise' | 'gt' | 'lt';
export interface Contact {
  sig: SignalId;
  kind: ContactKind;
  /** the limit, for compare contacts */
  value?: number;
}

export const isCompare = (k: ContactKind) => k === 'gt' || k === 'lt';

/** "!TOP", "^NEXT", "P>8": the text form used by parseRung, hints and tests */
export const contactToken = (c: Contact) =>
  c.kind === 'gt' || c.kind === 'lt' ? `${c.sig}${c.kind === 'gt' ? '>' : '<'}${c.value ?? 0}`
  : (c.kind === 'nc' ? '!' : c.kind === 'rise' ? '^' : '') + c.sig;

/** out = plain coil, set/reset = latch, ton = on-delay timer, tof = off-delay timer, ctu = up counter */
export type CoilKind = 'out' | 'set' | 'reset' | 'ton' | 'tof' | 'ctu';
export interface Coil {
  kind: CoilKind;
  target: SignalId;
  /** seconds for a timer, count for a counter */
  preset?: number;
}

export interface Rung {
  coil: Coil;
  /** parallel branches; an empty row is an open circuit */
  rows: Contact[][];
  /** contacts after the branches join; empty means a plain wire */
  series: Contact[];
}

export type Program = Rung[];

/** Everything the PLC remembers between scans. */
export interface Plc {
  sig: Signals;
  /** signal values at the end of the previous scan, for rising-edge contacts */
  prev: Signals;
  /** timer accumulated seconds */
  acc: Record<SignalId, number>;
  /** counter values */
  count: Record<SignalId, number>;
  /** counter rung state last scan, to count rising edges */
  lastIn: Record<SignalId, boolean>;
  /** analog input values this scan */
  num: Nums;
}

export function newPlc(signals: SignalId[]): Plc {
  const sig: Signals = {};
  for (const s of signals) sig[s] = false;
  return { sig, prev: { ...sig }, acc: {}, count: {}, lastIn: {}, num: {} };
}

export function contactPasses(c: Contact, s: Signals, prev: Signals, num: Nums = {}): boolean {
  if (c.kind === 'gt') return (num[c.sig] ?? 0) > (c.value ?? 0);
  if (c.kind === 'lt') return (num[c.sig] ?? 0) < (c.value ?? 0);
  const v = !!s[c.sig];
  if (c.kind === 'nc') return !v;
  if (c.kind === 'rise') return v && !prev[c.sig];
  return v;
}

export function evalRung(r: Rung, s: Signals, prev: Signals, num: Nums = {}): boolean {
  const branch = r.rows.some((row) => row.length > 0 && row.every((c) => contactPasses(c, s, prev, num)));
  return branch && r.series.every((c) => contactPasses(c, s, prev, num));
}

/**
 * One PLC scan. Inputs are copied in, then rungs are solved top to bottom;
 * each coil updates at once, so later rungs see the new value.
 */
export function scan(p: Program, plc: Plc, inputs: Signals, dt: number, num: Nums = plc.num ?? {}): Plc {
  const prev = plc.sig;
  const s: Signals = { ...plc.sig, ...inputs };
  const acc = { ...plc.acc };
  const count = { ...plc.count };
  const lastIn = { ...plc.lastIn };
  for (const r of p) {
    const on = evalRung(r, s, prev, num);
    const { kind, target, preset = 0 } = r.coil;
    switch (kind) {
      case 'out': s[target] = on; break;
      case 'set': if (on) s[target] = true; break;
      case 'reset':
        if (on) { s[target] = false; acc[target] = 0; count[target] = 0; }
        break;
      case 'ton':
        acc[target] = on ? (acc[target] ?? 0) + dt : 0;
        s[target] = on && acc[target] >= preset - 1e-9;
        break;
      case 'tof':
        // on at once with power; after power goes, stays on for the preset
        if (on) { acc[target] = 0; s[target] = true; }
        else if (s[target]) {
          acc[target] = (acc[target] ?? 0) + dt;
          if (acc[target] >= preset - 1e-9) { s[target] = false; acc[target] = 0; }
        }
        break;
      case 'ctu':
        if (on && !lastIn[target]) count[target] = (count[target] ?? 0) + 1;
        lastIn[target] = on;
        s[target] = (count[target] ?? 0) >= preset;
        break;
    }
  }
  return { sig: s, prev, acc, count, lastIn, num };
}

export interface RungFlow {
  /** rows[i][j]: power reaches the right side of contact j in row i */
  rows: boolean[][];
  /** power at the join point (after the branches) */
  join: boolean;
  series: boolean[];
  coil: boolean;
}

/** Where power flows in a rung, for highlighting energized wires. */
export function rungFlow(r: Rung, s: Signals, prev: Signals, num: Nums = {}): RungFlow {
  const rows = r.rows.map((row) => {
    let p = true;
    return row.map((c) => (p = p && contactPasses(c, s, prev, num)));
  });
  const join = rows.some((f, i) => r.rows[i].length > 0 && f[f.length - 1]);
  let p = join;
  const series = r.series.map((c) => (p = p && contactPasses(c, s, prev, num)));
  return { rows, join, series, coil: p };
}

export function countContacts(p: Program): number {
  return p.reduce((n, r) => n + r.series.length + r.rows.reduce((m, row) => m + row.length, 0), 0);
}

/** Parse a compact text form, handy for tests and reference solutions:
 *  "UP = (BTN | UP) & !TOP & !DOWN"  -> rows [[BTN],[UP]], series [!TOP,!DOWN]
 *  "S M1 = BTN", "R M1 = T2", "TON T1 2 = M1", "CTU C1 3 = ^EYE"
 *  Prefix ! = normally closed, ^ = rising edge. "P>8", "P<6" = compare. */
export function parseRung(text: string): Rung {
  const [lhs, rhs] = text.split('=').map((t) => t.trim());
  const contact = (t: string): Contact => {
    t = t.trim();
    const cmp = /^(\w+)\s*([<>])\s*(-?[\d.]+)$/.exec(t);
    if (cmp) return { sig: cmp[1], kind: cmp[2] === '>' ? 'gt' : 'lt', value: Number(cmp[3]) };
    if (t.startsWith('!')) return { sig: t.slice(1), kind: 'nc' };
    if (t.startsWith('^')) return { sig: t.slice(1), kind: 'rise' };
    return { sig: t, kind: 'no' };
  };
  const andList = (t: string) => t.split('&').map((x) => x.trim()).filter(Boolean).map(contact);
  let rowsText = rhs;
  let series: Contact[] = [];
  const m = rhs.match(/^\((.*)\)\s*(?:&(.*))?$/);
  if (m) {
    rowsText = m[1];
    series = m[2] ? andList(m[2]) : [];
  }
  const rows = rowsText.split('|').map(andList);
  const parts = lhs.split(/\s+/);
  let coil: Coil;
  if (parts[0] === 'S') coil = { kind: 'set', target: parts[1] };
  else if (parts[0] === 'R') coil = { kind: 'reset', target: parts[1] };
  else if (parts[0] === 'TON') coil = { kind: 'ton', target: parts[1], preset: Number(parts[2]) };
  else if (parts[0] === 'TOF') coil = { kind: 'tof', target: parts[1], preset: Number(parts[2]) };
  else if (parts[0] === 'CTU') coil = { kind: 'ctu', target: parts[1], preset: Number(parts[2]) };
  else coil = { kind: 'out', target: parts[0] };
  return { coil, rows, series };
}
