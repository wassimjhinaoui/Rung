// Hints drawn as the piece of ladder that fixes the failure (data in sim/hints.ts).
import { parseRung } from '../sim/ladder';
import { signalsFor, LEVELS, type LevelId } from '../sim/levels';
import { sigText } from '../i18n';
import { Rung } from './Ladder';
import { demoLayout } from './Demo';
import { FIXES } from '../sim/hints';

const GAP = 10;
const ZOOM = 1.15;

export function HintFix({ level, fail }: { level: LevelId; fail: string }) {
  const fix = FIXES[`${level}:${fail}`];
  if (!fix) return null;
  const program = fix.rungs.map(parseRung);
  const lv = LEVELS.find((l) => l.id === level)!;
  const groups = new Map(signalsFor(lv).map((s) => [s.id, s.group]));
  const name = (id: string) => (id === '_' ? { name: '…', short: '' } : sigText(level, id, groups.get(id) ?? 'relay'));

  const layouts = program.map(demoLayout);
  const width = Math.max(...layouts.map((l) => l.needed));
  const railR = width - 8;
  const coilX = railR - 46;
  let y = 4;
  const tops = layouts.map((l) => { const top = y; y += l.height + GAP; return top; });
  const height = y - GAP + 8;
  return (
    <svg class="ladder hint-ladder" viewBox={`0 0 ${width} ${height}`} width={width * ZOOM} height={height * ZOOM} aria-hidden="true">
      <line class="rail" x1={8} y1={0} x2={8} y2={height - 4} />
      <line class="rail" x1={railR} y1={0} x2={railR} y2={height - 4} />
      {program.map((r, ri) => (
        <Rung key={ri} rung={r} ri={ri} top={tops[ri]} l={layouts[ri]} coilX={coilX} railR={railR}
          live={null} locked name={name} canRemove={false} fix={fix.mark} />
      ))}
    </svg>
  );
}
