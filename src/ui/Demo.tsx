// Tiny working rungs for the manual. Each one is drawn by the same code as the
// real ladder board and driven by the real simulator, so what the player sees
// here is exactly how the block behaves in a level. Hold the buttons to try it.
import { useEffect, useRef, useState } from 'preact/hooks';
import { newPlc, parseRung, scan, type Rung as RungT, type Plc } from '../sim/ladder';
import type { BlockId } from '../sim/levels';
import type { Live } from '../state';
import { t } from '../i18n';
import { RAIL_L, RH, Rung, type Layout } from './Ladder';

/** num: an analog input worked by a slider, for compare blocks */
interface Spec { rungs: string[]; inputs: string[]; flash?: string; num?: { id: string; min: number; max: number } }

const SPECS: Record<BlockId, Spec> = {
  contact: { rungs: ['LAMP = A & B'], inputs: ['A', 'B'] },
  nc: { rungs: ['LAMP = !A'], inputs: ['A'] },
  rise: { rungs: ['LAMP = ^A'], inputs: ['A'], flash: 'LAMP' },
  coil: { rungs: ['LAMP = A'], inputs: ['A'] },
  branch: { rungs: ['LAMP = (A | B)'], inputs: ['A', 'B'] },
  latch: { rungs: ['S LAMP = A', 'R LAMP = B'], inputs: ['A', 'B'] },
  relay: { rungs: ['M1 = A', 'LAMP = M1'], inputs: ['A'] },
  timer: { rungs: ['TON T1 2 = A', 'LAMP = T1'], inputs: ['A'] },
  counter: { rungs: ['CTU C1 3 = A', 'LAMP = C1', 'R C1 = B'], inputs: ['A', 'B'] },
  offdelay: { rungs: ['TOF T1 2 = A', 'LAMP = T1'], inputs: ['A'] },
  compare: { rungs: ['LAMP = A>6'], inputs: [], num: { id: 'A', min: 0, max: 10 } },
};

const DT = 0.05;
const GAP = 10;
const FLASH_MS = 350;
const ZOOM = 1.3; // a touch larger than the board, so labels read well on a phone

// same grid as the board, without the empty "+" cells an editor needs
export function demoLayout(r: RungT): Layout {
  const cols = Math.max(...r.rows.map((row) => row.length));
  const joinX = RAIL_L + 10 + 56 * cols + (r.rows.length > 1 ? 10 : 0);
  return { rows: r.rows.length, joinX, showSeriesAdd: false, needed: joinX + 56 * r.series.length + 92, height: RH * r.rows.length };
}

/** the thing the rung switches: a lamp that lights while LAMP is on */
function Bulb({ on, label }: { on: boolean; label: string }) {
  return (
    <span class={`bulb${on ? ' on' : ''}`} role="img" aria-label={`${label}: ${on ? t('ui.on') : t('ui.off')}`}>
      <svg viewBox="0 0 40 44" aria-hidden="true">
        <circle class="glow" cx="20" cy="17" r="18" />
        <path class="glass" d="M20 4a12 12 0 0 0-7 21.8c1.3 1 2 2.4 2 4V31h10v-1.2c0-1.6.7-3 2-4A12 12 0 0 0 20 4z" />
        <path class="filament" d="M16 24l2-6 2 4 2-4 2 6" />
        <rect class="base" x="15" y="32" width="10" height="7" rx="2" />
      </svg>
    </span>
  );
}

export function BlockDemo({ b }: { b: BlockId }) {
  const spec = SPECS[b];
  const [program] = useState(() => spec.rungs.map(parseRung));
  const ids = [...new Set(program.flatMap((r) => [r.coil.target, ...r.rows.flat().map((c) => c.sig), ...r.series.map((c) => c.sig)]))];
  const plc = useRef<Plc>(newPlc(ids));
  const held = useRef<Record<string, boolean>>({});
  const num = useRef<Record<string, number>>(spec.num ? { [spec.num.id]: 3 } : {});
  const flashAt = useRef(0);
  const [, setTick] = useState(0);
  const [down, setDown] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let last = '';
    const id = setInterval(() => {
      const next = scan(program, plc.current, held.current, DT, num.current);
      if (spec.flash && next.sig[spec.flash] && !plc.current.sig[spec.flash]) flashAt.current = performance.now();
      plc.current = next;
      // only re-render when something visible changed
      const key = JSON.stringify([next.sig, next.acc, next.count, next.num]);
      const flashing = spec.flash && performance.now() - flashAt.current < FLASH_MS;
      if (key !== last || flashing) { last = flashing ? '' : key; setTick((n) => n + 1); }
    }, DT * 1000);
    return () => clearInterval(id);
  }, []);

  const press = (id: string, v: boolean) => {
    if (held.current[id] === v) return;
    held.current = { ...held.current, [id]: v };
    setDown({ ...held.current });
  };

  const p = plc.current;
  const sig = { ...p.sig };
  if (spec.flash && performance.now() - flashAt.current < FLASH_MS) sig[spec.flash] = true;
  const lv: Live = { sig, prev: p.prev, acc: p.acc, count: p.count, num: p.num };

  const layouts = program.map(demoLayout);
  const width = Math.max(...layouts.map((l) => l.needed));
  const railR = width - 8;
  const coilX = railR - 46;
  let y = 4;
  const tops = layouts.map((l) => { const top = y; y += l.height + GAP; return top; });
  const height = y - GAP + 8;
  const lamp = t('demo.lamp');
  const name = (id: string) => (id === 'LAMP' ? { name: lamp, short: lamp } : { name: id, short: id });

  return (
    <div class="demo">
      <svg class="ladder demo-ladder" viewBox={`0 0 ${width} ${height}`} width={width * ZOOM} height={height * ZOOM} aria-hidden="true">
        <line class="rail live" x1={RAIL_L} y1={0} x2={RAIL_L} y2={height - 4} />
        <line class="rail" x1={railR} y1={0} x2={railR} y2={height - 4} />
        {program.map((r, ri) => (
          <Rung key={ri} rung={r} ri={ri} top={tops[ri]} l={layouts[ri]} coilX={coilX} railR={railR}
            live={lv} locked name={name} canRemove={false} />
        ))}
      </svg>
      <div class="demo-inputs">
        {spec.num && (
          <label class="demo-slider">
            <span>{spec.num.id} = {num.current[spec.num.id]}</span>
            <input type="range" min={spec.num.min} max={spec.num.max} step={0.5} value={num.current[spec.num.id]}
              onInput={(e) => { num.current = { ...num.current, [spec.num!.id]: Number((e.target as HTMLInputElement).value) }; setTick((n) => n + 1); }} />
          </label>
        )}
        {spec.inputs.map((id) => {
          const hold = (v: boolean) => (e: Event) => { e.preventDefault(); press(id, v); };
          return (
            <button key={id} class={`btn small hold${down[id] ? ' on' : ''}`}
              onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerLeave={hold(false)} onPointerCancel={hold(false)}
              onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) hold(true)(e); }}
              onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') hold(false)(e); }}
              onContextMenu={(e) => e.preventDefault()}>
              <span class="led" />{t('ui.holdBtn', { name: id })}
            </button>
          );
        })}
        <Bulb on={!!sig.LAMP} label={lamp} />
      </div>
    </div>
  );
}
