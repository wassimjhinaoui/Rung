// Share a ladder as a link: the program goes in the URL hash, so no server is needed.
import { contactToken, type Contact, type CoilKind, type Program } from './sim/ladder';
import { LEVELS, type LevelId } from './sim/levels';

// Compact text: rungs split by ";", coil "kind:target:preset", rows by "|", contacts by ",".
// Contacts are prefixed ! (normally closed) or ^ (rising edge); compares read "P>8".
// append only: links already shared store the index
const COILS: CoilKind[] = ['out', 'set', 'reset', 'ton', 'ctu', 'tof'];
const SAFE = /^[A-Z0-9]{1,8}$/;

const enc = contactToken;
function dec(t: string): Contact {
  const cmp = /^([A-Z0-9]{1,8})([<>])(-?\d{1,3}(?:\.\d{1,2})?)$/.exec(t);
  if (cmp) return { sig: cmp[1], kind: cmp[2] === '>' ? 'gt' : 'lt', value: Number(cmp[3]) };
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
  const analog = new Set((lv.machine.analog ?? []).map((a) => a.id));
  try {
    const program: Program = body.split(';').map((rs) => {
      const [coilT, rowsT, seriesT] = rs.split('=');
      const [kind, target, preset] = coilT.split(':');
      if (!COILS.includes(kind as CoilKind) || !known.has(target)) throw 0;
      const list = (t: string) => (t ? t.split(',').map(dec) : []);
      const rows = rowsT.split('|').map(list);
      const series = list(seriesT ?? '');
      for (const c of [...rows.flat(), ...series]) {
        const cmp = c.kind === 'gt' || c.kind === 'lt';
        if (!SAFE.test(c.sig) || !(cmp ? analog : known).has(c.sig)) throw 0;
      }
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

// ---------- challenges ----------
// "I solved this goal with N contacts, can you?" The link carries only the
// level, the goal and the count, never the ladder, so it gives nothing away.
export interface Challenge { level: LevelId; goal: number; n: number }

export const encodeChallenge = (c: Challenge) => `#c=${c.level}.${c.goal}.${c.n}`;

export function decodeChallenge(hash: string): Challenge | null {
  const m = /^#c=([a-z]+)\.(\d{1,2})\.(\d{1,3})$/.exec(hash);
  if (!m) return null;
  const lv = LEVELS.find((l) => l.id === m[1]);
  const goal = Number(m[2]);
  const n = Number(m[3]);
  if (!lv || goal >= lv.goals.length || n < 1) return null;
  return { level: lv.id, goal, n };
}
