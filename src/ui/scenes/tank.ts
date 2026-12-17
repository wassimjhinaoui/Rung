// Rooftop water tank in the daytime: pump on the roof, tank on stilts, house below.
import { HIGH_MARK, LOW_MARK } from '../../sim/tank';
import type { Signals } from '../../sim/ladder';
import { el, makeFail, makeRoot, type Label, type Scene } from './svg';

const TX = 150, TW = 86, TTOP = 34, TH = 112; // tank box
const TBOT = TTOP + TH;
const ROOF = 172;
const yOf = (lv: number) => TBOT - lv * TH;

const SVG = `
<defs>
  <linearGradient id="tk-sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#8ccbef"/><stop offset="1" stop-color="#d6eefa"/>
  </linearGradient>
  <linearGradient id="tk-water" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#4fb3e8"/><stop offset="1" stop-color="#1b5d8c"/>
  </linearGradient>
  <linearGradient id="tk-steel" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#5c6773"/><stop offset=".45" stop-color="#8d98a4"/><stop offset="1" stop-color="#4a545e"/>
  </linearGradient>
  <clipPath id="tk-clip"><rect x="${TX + 3}" y="${TTOP + 3}" width="${TW - 6}" height="${TH - 6}" rx="4"/></clipPath>
</defs>
<rect width="316" height="196" fill="url(#tk-sky)"/>
<circle cx="40" cy="30" r="11" fill="#ffd45c"/>
<path d="M0 ${ROOF - 30} h40 v-20 h30 v20 h20 V${ROOF} H0Z M260 ${ROOF - 40} h24 v-14 h32 V${ROOF} H260Z" fill="#9fb3c4"/>
<rect x="12" y="${ROOF - 22}" width="6" height="7" fill="#d6e4ee"/>
<rect x="290" y="${ROOF - 40}" width="6" height="7" fill="#d6e4ee"/>
<rect x="0" y="${ROOF}" width="316" height="30" fill="#8b949c"/>
<rect x="0" y="${ROOF}" width="316" height="3" fill="#a7b0b8"/>
<g fill="#4c5866">
  <rect x="${TX + 8}" y="${TBOT}" width="5" height="${ROOF - TBOT}"/>
  <rect x="${TX + TW - 13}" y="${TBOT}" width="5" height="${ROOF - TBOT}"/>
  <path d="M${TX + 10} ${TBOT + 4} L${TX + TW - 10} ${ROOF - 4} M${TX + TW - 10} ${TBOT + 4} L${TX + 10} ${ROOF - 4}" stroke="#4c5866" stroke-width="2"/>
</g>
<rect x="${TX}" y="${TTOP}" width="${TW}" height="${TH}" rx="7" fill="#eef4f8" stroke="url(#tk-steel)" stroke-width="4"/>
`;

export function tankScene(host: HTMLElement, label: Label, aria: string): Scene {
  const root = makeRoot(host, '0 0 316 196', aria, SVG);

  const clip = el('g', { 'clip-path': 'url(#tk-clip)' }, root);
  const water = el('rect', { x: TX, width: TW, fill: 'url(#tk-water)', class: 'water' }, clip);
  const surface = el('path', { class: 'surface', fill: 'none', stroke: '#9fdcff', 'stroke-width': 1.5 }, clip);

  // level marks and their floats
  const marks = el('g', { class: 'labels' }, root);
  for (const [lv, id] of [[HIGH_MARK, 'HI'], [LOW_MARK, 'LO']] as const) {
    el('line', { x1: TX + 3, x2: TX + TW - 3, y1: yOf(lv), y2: yOf(lv), stroke: '#4e5d72', 'stroke-dasharray': '3 3', opacity: 0.6 }, marks);
    el('text', { x: TX + TW + 16, y: yOf(lv) + 3 }, marks).textContent = label(id);
  }
  const hiLamp = el('circle', { cx: TX + TW + 9, cy: yOf(HIGH_MARK), r: 3.5, class: 'lamp' }, root);
  const loLamp = el('circle', { cx: TX + TW + 9, cy: yOf(LOW_MARK), r: 3.5, class: 'lamp' }, root);

  // pump and pipe up to the tank
  const pipe = el('path', { d: `M86 ${ROOF - 16} H118 V${TTOP - 8} H${TX + 24} V${TTOP + 6}`, class: 'pipe' }, root);
  const flow = el('path', { d: `M86 ${ROOF - 16} H118 V${TTOP - 8} H${TX + 24} V${TTOP + 6}`, class: 'flow' }, root);
  const pump = el('g', { class: 'pump', transform: `translate(66 ${ROOF - 16})` }, root);
  el('rect', { x: -22, y: -16, width: 44, height: 30, rx: 5, fill: '#20262d', stroke: '#3b444e' }, pump);
  const fan = el('g', { class: 'fan' }, pump);
  el('circle', { r: 10, fill: '#39424c', stroke: '#8a96a2', 'stroke-width': 1.5 }, fan);
  el('path', { d: 'M0 -9 V9 M-9 0 H9 M-6 -6 L6 6 M6 -6 L-6 6', stroke: '#8a96a2', 'stroke-width': 1.3 }, fan);
  const pumpLamp = el('circle', { cx: 15, cy: -10, r: 3, class: 'lamp' }, pump);
  el('text', { y: 26, 'text-anchor': 'middle', class: 'tag' }, pump).textContent = label('PUMP');
  const smoke = el('g', { class: 'smoke' }, pump);
  for (let i = 0; i < 4; i++) el('circle', { cx: -6 + i * 5, cy: -18, r: 6, style: `--i:${i}` }, smoke);

  // maintenance: a plumber with a hard hat and a striped sign
  const maint = el('g', { class: 'maint', transform: `translate(30 ${ROOF})` }, root);
  maint.innerHTML = `
    <rect x="-12" y="-34" width="22" height="13" rx="2" fill="url(#hazard)"/>
    <path d="M-1 -21 V0" stroke="#6b737c" stroke-width="2"/>
    <circle cx="20" cy="-27" r="5" fill="#e0b48a"/>
    <path d="M14 -29 a6 5 0 0 1 12 0z" fill="#ffb43a"/>
    <path d="M14 -21 h12 l2 14 h-16z" fill="#2f6bb0"/>
    <path d="M16 -7 v7 M24 -7 v7" stroke="#20324a" stroke-width="3"/>`;
  const defs = root.querySelector('defs')!;
  defs.insertAdjacentHTML('beforeend', `<pattern id="hazard" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#15191d"/><rect width="4" height="8" fill="#ffb43a"/></pattern>`);
  el('text', { x: 0, y: 12, 'text-anchor': 'middle', class: 'tag' }, maint).textContent = label('MAINT');

  // outflow to the house below, with drips when showers run
  el('path', { d: `M${TX + TW / 2} ${TBOT} V${ROOF + 30}`, class: 'pipe' }, root);
  const drain = el('path', { d: `M${TX + TW / 2} ${TBOT} V${ROOF + 30}`, class: 'flow drain' }, root);

  // alarm beacon on a pole
  const alarm = el('g', { transform: `translate(274 ${ROOF - 70})` }, root);
  el('rect', { x: -2, y: 8, width: 4, height: 32, fill: '#4c5866' }, alarm);
  const beacon = el('path', { d: 'M-9 8 V-2 a9 9 0 0 1 18 0 V8z', class: 'beacon' }, alarm);
  el('text', { y: -16, 'text-anchor': 'middle', class: 'tag' }, alarm).textContent = label('ALARM');

  // overflow spill
  const spill = el('path', { class: 'spill', d: `M${TX - 2} ${TTOP} q-8 30 -6 ${ROOF - TTOP} M${TX + TW + 2} ${TTOP} q8 30 6 ${ROOF - TTOP}` }, root);

  function render(v: { level: number; pump: boolean; alarm: boolean; draw: number; maint: boolean }, sig: Signals) {
    const y = yOf(Math.max(0, Math.min(1.05, v.level)));
    water.setAttribute('y', String(y));
    water.setAttribute('height', String(TBOT - y + 4));
    surface.setAttribute('d', `M${TX} ${y} q${TW / 4} -2 ${TW / 2} 0 t${TW / 2} 0`);
    hiLamp.classList.toggle('on', !!sig.HI);
    loLamp.classList.toggle('on', !!sig.LO);
    pumpLamp.classList.toggle('on', !!sig.PUMP);
    pump.classList.toggle('running', !!sig.PUMP);
    flow.classList.toggle('on', !!sig.PUMP);
    pipe.classList.toggle('on', !!sig.PUMP);
    drain.classList.toggle('on', v.draw > 0.06);
    maint.classList.toggle('on', v.maint);
    beacon.classList.toggle('on', !!sig.ALARM);
    spill.classList.toggle('on', v.level >= 1);
  }

  const fail = makeFail(root, {
    overflow: ['SPLOOSH', TX + TW / 2, TTOP - 12],
    dry: ['drip… drip', TX + TW / 2, TBOT - 20],
    chatter: ['KLAK KLAK', 70, ROOF - 52],
    maintRun: ['OUCH!', 40, ROOF - 52],
    noAlarm: ['?!', 260, ROOF - 96],
    falseAlarm: ['WEE-OO', 250, ROOF - 96],
  });

  return { root, render, fail };
}
