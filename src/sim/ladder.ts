// Ladder logic: pure functions, no DOM.
// A rung drives one coil. Its logic is: (row 1 OR row 2 OR ...) AND series.
// Each row and the series are contacts in series (AND).

export type InputId = 'BTN' | 'TOP' | 'BOT' | 'CAR';
export type OutputId = 'UP' | 'DOWN';
export type SignalId = InputId | OutputId;

export const INPUTS: InputId[] = ['BTN', 'TOP', 'BOT', 'CAR'];
export const OUTPUTS: OutputId[] = ['UP', 'DOWN'];

export interface Contact {
  sig: SignalId;
  /** normally closed: passes when the signal is OFF */
  nc: boolean;
}

export interface Rung {
  coil: OutputId;
  /** parallel branches; an empty row is an open circuit */
  rows: Contact[][];
  /** contacts after the branches join; empty means a plain wire */
  series: Contact[];
}

export type Program = Rung[];
export type Signals = Record<SignalId, boolean>;

export function emptySignals(): Signals {
  return { BTN: false, TOP: false, BOT: false, CAR: false, UP: false, DOWN: false };
}

export function contactPasses(c: Contact, s: Signals): boolean {
  return s[c.sig] !== c.nc;
}

export function evalRung(r: Rung, s: Signals): boolean {
  const branch = r.rows.some((row) => row.length > 0 && row.every((c) => contactPasses(c, s)));
  return branch && r.series.every((c) => contactPasses(c, s));
}

/**
 * One PLC scan: rungs are solved top to bottom, and each coil updates
 * immediately, so later rungs see the new value (like a real PLC).
 */
export function scan(p: Program, inputs: Signals): Signals {
  const s = { ...inputs };
  for (const r of p) s[r.coil] = evalRung(r, s);
  return s;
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
export function rungFlow(r: Rung, s: Signals): RungFlow {
  const rows = r.rows.map((row) => {
    let p = true;
    return row.map((c) => (p = p && contactPasses(c, s)));
  });
  const join = rows.some((f, i) => r.rows[i].length > 0 && f[f.length - 1]);
  let p = join;
  const series = r.series.map((c) => (p = p && contactPasses(c, s)));
  return { rows, join, series, coil: p };
}

export function countContacts(p: Program): number {
  return p.reduce((n, r) => n + r.series.length + r.rows.reduce((m, row) => m + row.length, 0), 0);
}

/** Parse a compact text form, handy for tests and reference solutions:
 *  "UP = (BTN | UP) & !TOP & !DOWN"  -> rows [[BTN],[UP]], series [!TOP,!DOWN]
 *  "UP = BTN & BOT | UP"             -> rows [[BTN,BOT],[UP]] */
export function parseRung(text: string): Rung {
  const [lhs, rhs] = text.split('=').map((t) => t.trim());
  const contact = (t: string): Contact => {
    const nc = t.startsWith('!');
    return { sig: (nc ? t.slice(1) : t).trim() as SignalId, nc };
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
  return { coil: lhs as OutputId, rows, series };
}
