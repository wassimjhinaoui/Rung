// Star-delta starter: an open control cabinet with the three contactors and
// the overload relay, a push-button station, and the motor driving a big
// ventilation fan. The motor's terminal box shows Y or Δ while it is wired.
import { STAR_TOP } from '../../sim/starter';
import type { Signals } from '../../sim/ladder';
import { el, makeFail, makeRoot, type Label, type Scene } from './svg';

const FLOOR = 186;
const CAB = { x: 10, y: 20, w: 120, h: 112 };
const MX = 192, MY = 122;   // motor centre
const FX = 272, FY = 122;    // fan centre
const FR = 36;

const SVG = `
<defs>
  <linearGradient id="st-wall" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#dfe6e3"/><stop offset="1" stop-color="#cdd6d2"/>
  </linearGradient>
  <linearGradient id="st-motor" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#3f7fb8"/><stop offset="1" stop-color="#2a5d8c"/>
  </linearGradient>
</defs>
<rect width="316" height="196" fill="url(#st-wall)"/>
<rect x="0" y="${FLOOR}" width="316" height="10" fill="#7f8a86"/>
<rect x="0" y="${FLOOR}" width="316" height="2" fill="#9aa5a1"/>
<!-- fan duct in the wall -->
<circle cx="${FX}" cy="${FY}" r="${FR + 7}" fill="#9aa5a1"/>
<circle cx="${FX}" cy="${FY}" r="${FR + 2}" fill="#3b4442"/>
<!-- cabinet -->
<rect x="${CAB.x - 3}" y="${CAB.y - 3}" width="${CAB.w + 6}" height="${CAB.h + 6}" rx="5" fill="#8b9692"/>
<rect x="${CAB.x}" y="${CAB.y}" width="${CAB.w}" height="${CAB.h}" rx="3" fill="#eef1ef"/>
<path d="M${CAB.x + 6} ${CAB.y + 10} H${CAB.x + CAB.w - 6}" stroke="#b9c2bf" stroke-width="5"/>
<path d="M${CAB.x + 6} ${CAB.y + 72} H${CAB.x + CAB.w - 6}" stroke="#b9c2bf" stroke-width="5"/>
<!-- cable tray to the motor -->
<path d="M${CAB.x + CAB.w} ${CAB.y + 96} H${MX - 6} V${MY - 26}" fill="none" stroke="#4a5452" stroke-width="5" stroke-linejoin="round"/>
<!-- motor feet and base -->
<rect x="${MX - 24}" y="${MY + 18}" width="48" height="${FLOOR - MY - 18}" fill="#5b6563"/>
<rect x="${MX - 30}" y="${MY + 18}" width="60" height="5" rx="1" fill="#4a5452"/>
<path d="M${MX + 30} ${MY} H${FX}" stroke="#6b7573" stroke-width="6"/>
`;

export function starterScene(host: HTMLElement, label: Label, aria: string): Scene {
  const root = makeRoot(host, '0 0 316 196', aria, SVG);

  // three contactors on the top rail: a body, a window with the moving bar, a lamp
  const contactor = (x: number, id: string) => {
    const g = el('g', { class: 'contactor', transform: `translate(${x} ${CAB.y + 16})` }, root);
    el('rect', { x: -15, y: 0, width: 30, height: 40, rx: 3, fill: '#3a4341' }, g);
    el('rect', { x: -10, y: 6, width: 20, height: 14, rx: 2, fill: '#1f2625' }, g);
    el('rect', { x: -8, y: 8, width: 16, height: 5, rx: 1, class: 'bar' }, g);
    el('circle', { cx: 0, cy: 30, r: 3.2, class: 'lamp' }, g);
    el('text', { x: 0, y: 54, 'text-anchor': 'middle', class: 'tag' }, g).textContent = label(id);
    return g;
  };
  const km = contactor(CAB.x + 22, 'KM');
  const ky = contactor(CAB.x + 60, 'KY');
  const kd = contactor(CAB.x + 98, 'KD');

  // overload relay below the main contactor: a red flag pops out on a trip
  const ol = el('g', { class: 'olrelay', transform: `translate(${CAB.x + 21} ${CAB.y + 80})` }, root);
  el('rect', { x: -15, y: 0, width: 30, height: 18, rx: 3, fill: '#5d6765' }, ol);
  el('rect', { x: -6, y: 5, width: 12, height: 8, rx: 1, class: 'flag' }, ol);
  el('text', { x: 0, y: 30, 'text-anchor': 'middle', class: 'tag' }, ol).textContent = label('OL');

  // push-button station on the cabinet's lower rail
  const button = (x: number, id: string, cls: string) => {
    const g = el('g', { class: 'remote', transform: `translate(${x} ${CAB.y + 89})` }, root);
    el('rect', { x: -11, y: -11, width: 22, height: 22, rx: 4, fill: '#f6f7f6', stroke: '#9aa5a1' }, g);
    const b = el('circle', { r: 7, class: `pbtn ${cls}` }, g);
    const lit = el('circle', { r: 7, class: 'pbtn-lit' }, g);
    el('circle', { r: 7, class: 'ring' }, g);
    el('text', { y: 24, 'text-anchor': 'middle', class: 'tag' }, g).textContent = label(id);
    return { g, b, lit };
  };
  const start = button(CAB.x + 66, 'START', 'g');
  const stop = button(CAB.x + 102, 'STOP', 'r');

  // motor: finned body, terminal box showing how it is wired
  const motor = el('g', { class: 'bigmotor' }, root);
  el('rect', { x: MX - 30, y: MY - 22, width: 60, height: 44, rx: 10, fill: 'url(#st-motor)' }, motor);
  for (let i = 0; i < 6; i++) el('path', { d: `M${MX - 22 + i * 9} ${MY - 20} V${MY + 20}`, stroke: '#24527c', 'stroke-width': 2 }, motor);
  el('rect', { x: MX - 12, y: MY - 34, width: 24, height: 14, rx: 2, fill: '#2a5d8c' }, motor);
  const wiring = el('text', { x: MX, y: MY - 23.5, 'text-anchor': 'middle', class: 'wiring' }, motor);
  const smoke = el('g', { class: 'smoke' }, root);
  for (const [dx, r] of [[-8, 6], [2, 8], [12, 6]]) el('circle', { cx: MX + dx, cy: MY - 40, r, fill: '#9aa0a0' }, smoke);

  // fan: five blades that turn with the motor
  const fan = el('g', { transform: `translate(${FX} ${FY})` }, root);
  const blades = el('g', {}, fan);
  for (let i = 0; i < 5; i++) {
    el('path', { d: 'M0 -4 C12 -10 30 -14 34 -4 C30 2 14 4 0 4 Z', fill: '#c3ccc9', stroke: '#8b9692', transform: `rotate(${i * 72})` }, blades);
  }
  el('circle', { r: 7, fill: '#5d6765' }, fan);
  // guard
  el('circle', { cx: FX, cy: FY, r: FR, fill: 'none', stroke: '#6b7573', 'stroke-width': 1.5 }, root);
  el('path', { d: `M${FX - FR} ${FY} H${FX + FR} M${FX} ${FY - FR} V${FY + FR}`, stroke: '#6b7573', 'stroke-width': 1 }, root);

  // speed gauge: a bar under the fan with the star limit marked
  const GX = FX - 34, GW = 68, GY = FY - FR - 22;
  el('rect', { x: GX, y: GY, width: GW, height: 7, rx: 3.5, fill: '#b9c2bf' }, root);
  const gauge = el('rect', { x: GX, y: GY, width: 0, height: 7, rx: 3.5, class: 'gauge' }, root);
  el('path', { d: `M${GX + GW * STAR_TOP} ${GY - 3} v13`, stroke: '#3a4341', 'stroke-width': 1.5 }, root);
  el('text', { x: GX + GW * STAR_TOP, y: GY - 5, 'text-anchor': 'middle', class: 'tag' }, root).textContent = 'Y';
  el('text', { x: GX + GW, y: GY - 5, 'text-anchor': 'middle', class: 'tag' }, root).textContent = 'Δ';

  // the short circuit flash between the star and delta contactors
  const arc = el('path', { class: 'arc', d: `M${CAB.x + 60} ${CAB.y + 62} l8 -8 l-6 0 l10 -10 M${CAB.x + 98} ${CAB.y + 62} l-8 -8 l6 0 l-10 -10` }, root);

  function render(v: { speed: number; angle: number; km: boolean; ky: boolean; kd: boolean; start: boolean; stop: boolean; ol: boolean }, sig: Signals) {
    for (const [g, on] of [[km, v.km], [ky, v.ky], [kd, v.kd]] as const) g.classList.toggle('on', on);
    // the coil asked but the contacts have not moved yet
    for (const [g, id] of [[km, 'KM'], [ky, 'KY'], [kd, 'KD']] as const) g.classList.toggle('moving', !!sig[id] !== (g === km ? v.km : g === ky ? v.ky : v.kd));
    ol.classList.toggle('on', v.ol);
    for (const [b, on] of [[start, v.start], [stop, v.stop]] as const) {
      b.lit.classList.toggle('on', on); b.b.classList.toggle('on', on); b.g.classList.toggle('pressed', on);
    }
    blades.setAttribute('transform', `rotate(${v.angle.toFixed(1)})`);
    gauge.setAttribute('width', String(Math.max(0, v.speed * GW)));
    gauge.classList.toggle('full', v.speed > 0.97);
    wiring.textContent = v.km && v.ky ? 'Y' : v.km && v.kd ? 'Δ' : '';
    motor.classList.toggle('on', v.km && (v.ky || v.kd));
    arc.classList.toggle('on', v.ky && v.kd);
  }

  const fail = makeFail(root, {
    unasked: ['HEY!', FX, 150],
    noStart: ['?', MX, 76],
    noHold: ['?', MX, 76],
    noStar: ['HMMM', MX, 76],
    noStop: ['STOP?!', FX, 150],
    short: ['BANG!', CAB.x + 79, 20],
    gapShort: ['BANG!', CAB.x + 79, 20],
    jolt: ['CLUNK', CAB.x + 22, 20],
    stuckStar: ['SLOW…', FX, 150],
    overload: ['SMOKE', MX, 66],
    autoRestart: ['WHOA!', FX, 150],
  });

  return { root, render, fail };
}
