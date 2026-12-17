// Paint mixer: a glass-front tank fed by a yellow and a blue line, a mixer on
// top, a drain valve over the can below, and the finished cans on the floor.
import { HI_AT, LO_AT } from '../../sim/mixer';
import type { Signals } from '../../sim/ladder';
import { el, makeFail, makeRoot, type Label, type Scene } from './svg';

const FLOOR = 186;
const TX = 112, TW = 92, TY = 50, TH = 104; // tank inside
const CX = TX + TW / 2;
const yOf = (level: number) => TY + TH - level * TH;

const SVG = `
<defs>
  <linearGradient id="mx-wall" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#e6e4ee"/><stop offset="1" stop-color="#d4d2df"/>
  </linearGradient>
  <linearGradient id="mx-glass" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".18" stop-color="#fff" stop-opacity=".05"/>
    <stop offset=".8" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".2"/>
  </linearGradient>
  <clipPath id="mx-in"><rect x="${TX}" y="${TY}" width="${TW}" height="${TH}" rx="8"/></clipPath>
</defs>
<rect width="316" height="196" fill="url(#mx-wall)"/>
<rect x="0" y="${FLOOR}" width="316" height="10" fill="#8d8a9b"/>
<rect x="0" y="${FLOOR}" width="316" height="2" fill="#a9a6b6"/>
<path d="M14 ${FLOOR} V120 M302 ${FLOOR} V120" stroke="#c9c6d4" stroke-width="2"/>
<path d="M0 10 H${TX + 18} V${TY - 10}" fill="none" stroke="#d9a400" stroke-width="7" stroke-linejoin="round"/>
<path d="M316 10 H${TX + TW - 18} V${TY - 10}" fill="none" stroke="#2f6fc4" stroke-width="7" stroke-linejoin="round"/>
<path d="M${TX - 4} ${TY + TH} l-6 ${FLOOR - TY - TH} M${TX + TW + 4} ${TY + TH} l6 ${FLOOR - TY - TH}" stroke="#5b596a" stroke-width="5"/>
`;

export function mixerScene(host: HTMLElement, label: Label, aria: string): Scene {
  const root = makeRoot(host, '0 0 316 196', aria, SVG);

  // fill valves and the two streams falling into the tank
  const fillGroup = el('g', { class: 'fill' }, root);
  for (const [x, color] of [[TX + 18, '#f2c200'], [TX + TW - 18, '#3d86e0']] as const) {
    el('rect', { x: x - 7, y: TY - 14, width: 14, height: 8, rx: 2, class: 'valve' }, fillGroup);
    el('path', { d: `M${x} ${TY - 6} V${TY + TH - 4}`, stroke: color, class: 'stream' }, fillGroup);
  }
  el('text', { x: TX + 8, y: TY - 7, 'text-anchor': 'end', class: 'tag' }, root).textContent = label('FILL');

  // tank: paint layers (yellow on blue) fade into green as it is mixed
  el('rect', { x: TX - 4, y: TY - 4, width: TW + 8, height: TH + 8, rx: 11, fill: '#5b596a' }, root);
  el('rect', { x: TX, y: TY, width: TW, height: TH, rx: 8, fill: '#f4f3f8' }, root);
  const paint = el('g', { 'clip-path': 'url(#mx-in)' }, root);
  const blue = el('rect', { x: TX, width: TW, fill: '#3d86e0' }, paint);
  const yellow = el('rect', { x: TX, width: TW, fill: '#f2c200' }, paint);
  const green = el('rect', { x: TX, width: TW, fill: '#2fa866' }, paint);
  const swirl = el('path', { class: 'swirl', fill: 'none', stroke: '#fff', 'stroke-width': 1.5, opacity: 0 }, paint);

  // mixer: motor on the lid, shaft, paddle that turns
  const motor = el('g', { class: 'motor' }, root);
  el('rect', { x: CX - 13, y: TY - 30, width: 26, height: 22, rx: 4, fill: '#2b2a35' }, motor);
  el('rect', { x: CX - 9, y: TY - 26, width: 18, height: 4, rx: 1, fill: '#4a4858' }, motor);
  el('path', { d: `M${CX} ${TY - 8} V${TY + TH - 22}`, stroke: '#3a3946', 'stroke-width': 3 }, root);
  const paddle = el('g', { class: 'paddle', transform: `translate(${CX} ${TY + TH - 18})` }, root);
  el('path', { d: 'M-22 -4 L22 4 M-22 4 L22 -4', stroke: '#3a3946', 'stroke-width': 4, 'stroke-linecap': 'round' }, paddle);
  const mixTag = el('text', { x: CX + 6, y: TY + 14, class: 'tag' }, root);
  mixTag.textContent = label('MIX');

  el('rect', { x: TX, y: TY, width: TW, height: TH, rx: 8, fill: 'url(#mx-glass)', stroke: '#8d8a9b', 'stroke-width': 1 }, root);

  // level sensors on the left wall of the tank
  const sensor = (at: number, id: string) => {
    const y = yOf(at);
    el('path', { d: `M${TX} ${y} h7`, stroke: '#8d8a9b', 'stroke-dasharray': '2 2' }, root);
    el('rect', { x: TX - 14, y: y - 4, width: 10, height: 8, rx: 2, fill: '#2b2a35' }, root);
    const lamp = el('circle', { cx: TX - 9, cy: y, r: 2.4, class: 'lamp' }, root);
    el('text', { x: TX - 18, y: y + 3.5, 'text-anchor': 'end', class: 'tag' }, root).textContent = label(id);
    return lamp;
  };
  const hiLamp = sensor(HI_AT, 'HI');
  const loLamp = sensor(LO_AT, 'LO');

  // drain valve and the can it pours into
  el('path', { d: `M${CX} ${TY + TH + 4} V${TY + TH + 10}`, stroke: '#5b596a', 'stroke-width': 6 }, root);
  const drainValve = el('rect', { x: CX - 8, y: TY + TH + 9, width: 16, height: 7, rx: 2, class: 'valve' }, root);
  const pour = el('path', { d: `M${CX} ${TY + TH + 16} V${FLOOR - 6}`, class: 'stream' }, root);
  el('text', { x: CX + 13, y: TY + TH + 16, class: 'tag' }, root).textContent = label('DRAIN');
  const can = (x: number, parent: Element) => {
    const g = el('g', { transform: `translate(${x} ${FLOOR})` }, parent);
    el('rect', { x: -9, y: -16, width: 18, height: 16, rx: 2, fill: '#b9bcc6', stroke: '#6d6b7c' }, g);
    const p = el('rect', { x: -9, y: -11, width: 18, height: 6, fill: '#2fa866' }, g);
    el('path', { d: 'M-7 -16 q7 -7 14 0', fill: 'none', stroke: '#6d6b7c' }, g);
    return p;
  };
  const shelf = el('g', {}, root);
  const done: SVGGElement[] = [];
  const canPaint = can(CX, root);

  // start button on a small post
  const pay = el('g', { class: 'remote', transform: `translate(48 ${FLOOR - 70})` }, root);
  el('rect', { x: -3, y: 16, width: 6, height: 54, fill: '#6d6b7c' }, pay);
  el('rect', { x: -14, y: -14, width: 28, height: 30, rx: 4, fill: '#f4f3f8', stroke: '#8d8a9b' }, pay);
  const startBtn = el('circle', { r: 7, class: 'pbtn g' }, pay);
  const startLit = el('circle', { r: 7, class: 'pbtn-lit' }, pay);
  el('circle', { r: 7, class: 'ring' }, pay);
  el('text', { y: -20, 'text-anchor': 'middle', class: 'tag' }, pay).textContent = label('START');

  let t = 0;
  function render(v: { level: number; mix: number; batches: number; start: boolean }, sig: Signals) {
    const top = yOf(v.level);
    const h = v.level * TH;
    // unmixed paint sits in layers: blue below, yellow above
    blue.setAttribute('y', String(top + h / 2)); blue.setAttribute('height', String(h / 2 + 1));
    yellow.setAttribute('y', String(top)); yellow.setAttribute('height', String(h / 2 + 0.5));
    green.setAttribute('y', String(top)); green.setAttribute('height', String(h + 1));
    green.setAttribute('opacity', String(v.mix));
    t += 0.2;
    swirl.setAttribute('d', `M${TX + 8} ${top + h * 0.4} q20 ${-8 + Math.sin(t) * 4} 38 0 t38 0 M${TX + 14} ${top + h * 0.7} q18 ${6 + Math.cos(t) * 4} 34 0 t34 0`);
    swirl.setAttribute('opacity', sig.MIX && v.level > 0.2 ? '.45' : '0');
    fillGroup.classList.toggle('on', !!sig.FILL);
    paddle.classList.toggle('on', !!sig.MIX);
    motor.classList.toggle('on', !!sig.MIX);
    drainValve.classList.toggle('on', !!sig.DRAIN);
    pour.classList.toggle('on', !!sig.DRAIN && v.level > 0.01);
    pour.setAttribute('stroke', v.mix > 0.5 ? '#2fa866' : '#c9a63a');
    canPaint.setAttribute('height', String(sig.DRAIN ? 6 : 0));
    canPaint.parentElement!.style.display = sig.DRAIN ? '' : 'none';
    hiLamp.classList.toggle('on', !!sig.HI);
    loLamp.classList.toggle('on', !!sig.LO);
    startLit.classList.toggle('on', !!sig.START);
    startBtn.classList.toggle('on', !!sig.START);
    pay.classList.toggle('pressed', !!sig.START);
    // finished cans line up on the right
    const n = Math.min(v.batches, 5);
    while (done.length < n) { done.push(can(232 + done.length * 20, shelf).parentElement as unknown as SVGGElement); }
    done.forEach((g, i) => { g.style.display = i < n ? '' : 'none'; });
  }

  const fail = makeFail(root, {
    unasked: ['HEY!', CX, TY - 36],
    overflow: ['SPLOSH', CX, TY - 36],
    notFull: ['?', CX, TY + 30],
    unmixed: ['STRIPES?', CX, TY + 30],
    dryRun: ['GRIND', CX, TY + 30],
    drainFill: ['GLUG GLUG', CX, TY + 30],
    stuck: ['…', CX, TY + 30],
    extraBatch: ['ONE MORE?!', 262, 120],
  });

  return { root, render, fail };
}
