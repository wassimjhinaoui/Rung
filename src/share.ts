// Share a ladder as a link: the program goes in the URL hash, so no server is needed.
import type { Contact, ContactKind, CoilKind, Program } from './sim/ladder';
import { LEVELS, type LevelId } from './sim/levels';

// Compact text: rungs split by ";", coil "kind:target:preset", rows by "|", contacts by ",".
// Contacts are prefixed ! (normally closed) or ^ (rising edge).
const C_PRE: Record<ContactKind, string> = { no: '', nc: '!', rise: '^' };
// append only: links already shared store the index
const COILS: CoilKind[] = ['out', 'set', 'reset', 'ton', 'ctu', 'tof'];
const SAFE = /^[A-Z0-9]{1,8}$/;

const enc = (c: Contact) => C_PRE[c.kind] + c.sig;
function dec(t: string): Contact {
  if (t.startsWith('!')) return { sig: t.slice(1), kind: 'nc' };
  if (t.startsWith('^')) return { sig: t.slice(1), kind: 'rise' };
  return { sig: t, kind: 'no' };
}

export function encode(level: LevelId, p: Program): string {
  const body = p.map((r) => {
    const coil = [r.coil.kind, r.coil.target, r.coil.preset ?? ''].join(':');
    const rows = r.rows.map((row) => row.map(enc).join(',')).join('|');
    return `${coil}=${rows}=${r.series.map(enc).join(',')}`;
  }).join(';');
  return `#l=${level}&p=${encodeURIComponent(body)}`;
}

/** Read a shared program from a hash. Returns null if anything looks wrong. */
export function decode(hash: string): { level: LevelId; program: Program } | null {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const level = q.get('l') as LevelId;
  const body = q.get('p');
  const lv = LEVELS.find((l) => l.id === level);
  if (!lv || !body || body.length > 4000) return null;
  const known = new Set([...lv.machine.inputs, ...lv.machine.outputs, ...lv.relays, ...lv.timers, ...lv.counters]);
  try {
    const program: Program = body.split(';').map((rs) => {
      const [coilT, rowsT, seriesT] = rs.split('=');
      const [kind, target, preset] = coilT.split(':');
      if (!COILS.includes(kind as CoilKind) || !known.has(target)) throw 0;
      const list = (t: string) => (t ? t.split(',').map(dec) : []);
      const rows = rowsT.split('|').map(list);
      const series = list(seriesT ?? '');
      for (const c of [...rows.flat(), ...series]) if (!SAFE.test(c.sig) || !known.has(c.sig)) throw 0;
      const n = Number(preset);
      return {
        coil: { kind: kind as CoilKind, target, ...(preset ? { preset: Math.min(60, Math.max(0, n)) } : {}) },
        rows: rows.length ? rows : [[]],
        series,
      };
    });
    if (!program.length || program.length > 30) return null;
    return { level, program };
  } catch {
    return null;
  }
}
