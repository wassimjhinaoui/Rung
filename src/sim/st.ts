// A ladder as IEC 61131-3 Structured Text, the text language every major
// PLC brand accepts. Timers and counters become the standard TON, TOF and
// CTU blocks; a rising-edge contact becomes an R_TRIG. Rungs keep their
// order, since a PLC solves them top to bottom just like the game does.
import type { Contact, Program, Rung, SignalId } from './ladder';

export interface StOptions {
  /** which signals are timers or counters, so their contacts read T1.Q */
  timers: SignalId[];
  counters: SignalId[];
  /** comment for each machine input and output: "START: Start button" */
  io: { id: SignalId; name: string; dir: 'in' | 'out' }[];
  relays: SignalId[];
  /** analog inputs, declared REAL */
  analog?: { id: SignalId; name: string }[];
}

const real = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(v));
const time = (s: number) => (Number.isInteger(s) ? `T#${s}S` : `T#${Math.round(s * 1000)}MS`);

export function toStructuredText(p: Program, o: StOptions): string {
  const fb = new Set([...o.timers, ...o.counters]);
  const edges: SignalId[] = [];
  const called = new Set<SignalId>();
  const timerKind: Record<SignalId, 'TON' | 'TOF'> = {};
  for (const r of p) if (r.coil.kind === 'ton' || r.coil.kind === 'tof') timerKind[r.coil.target] = r.coil.kind === 'ton' ? 'TON' : 'TOF';

  const name = (s: SignalId) => (fb.has(s) ? `${s}.Q` : s);
  const edgeName = (s: SignalId) => `${s}_RISE`;
  const term = (c: Contact) => {
    if (c.kind === 'gt' || c.kind === 'lt') return `(${c.sig} ${c.kind === 'gt' ? '>' : '<'} ${real(c.value ?? 0)})`;
    if (c.kind === 'nc') return `NOT ${name(c.sig)}`;
    if (c.kind === 'rise') {
      if (!edges.includes(c.sig)) edges.push(c.sig);
      return `${edgeName(c.sig)}.Q`;
    }
    return name(c.sig);
  };
  const and = (cs: Contact[]) => cs.map(term).join(' AND ');
  const expr = (r: Rung) => {
    const rows = r.rows.filter((row) => row.length);
    if (!rows.length) return 'FALSE';
    let e = rows.map(and).join(' OR ');
    if (r.series.length) e = (rows.length > 1 ? `(${e})` : e) + ' AND ' + and(r.series);
    return e;
  };

  const body: string[] = [];
  for (const r of p) {
    const e = expr(r);
    // edge detectors are called once, just before the first rung that reads them
    const before = edges.filter((s) => !called.has(s));
    for (const s of before) { body.push(`${edgeName(s)}(CLK := ${name(s)});`); called.add(s); }
    const { kind, target, preset = 0 } = r.coil;
    switch (kind) {
      case 'out': body.push(`${target} := ${e};`); break;
      case 'set': body.push(`IF ${e} THEN ${target} := TRUE; END_IF;`); break;
      case 'reset':
        if (o.counters.includes(target)) body.push(`${target}(CU := FALSE, RESET := ${e});`);
        else if (o.timers.includes(target)) body.push(`IF ${e} THEN ${target}(IN := FALSE); END_IF;`);
        else body.push(`IF ${e} THEN ${target} := FALSE; END_IF;`);
        break;
      case 'ton': case 'tof': body.push(`${target}(IN := ${e}, PT := ${time(preset)});`); break;
      case 'ctu': body.push(`${target}(CU := ${e}, PV := ${preset});`); break;
    }
  }

  const used = new Set<SignalId>();
  for (const r of p) {
    used.add(r.coil.target);
    for (const c of [...r.rows.flat(), ...r.series]) used.add(c.sig);
  }
  const vars: string[] = [];
  for (const a of o.analog ?? []) vars.push(`  ${a.id} : REAL; (* input: ${a.name} *)`);
  for (const io of o.io) vars.push(`  ${io.id} : BOOL; (* ${io.dir === 'in' ? 'input' : 'output'}: ${io.name} *)`);
  for (const s of o.relays) if (used.has(s)) vars.push(`  ${s} : BOOL;`);
  for (const s of o.timers) if (used.has(s)) vars.push(`  ${s} : ${timerKind[s] ?? 'TON'};`);
  for (const s of o.counters) if (used.has(s)) vars.push(`  ${s} : CTU;`);
  for (const s of edges) vars.push(`  ${edgeName(s)} : R_TRIG;`);

  return ['VAR', ...vars, 'END_VAR', '', ...(body.length ? body : ['(* empty ladder *)'])].join('\n');
}
