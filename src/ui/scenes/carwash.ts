// Car wash bay, side view: pay post at the entrance, the wash arch in the
// middle with its spray bar and blower, and the car eye across the bay.
import type { Signals } from '../../sim/ladder';
import { el, makeFail, makeRoot, type Label, type Scene } from './svg';

const FLOOR = 168;
const MID = 158;          // car centre when parked under the arch
const U = 120;            // one bay width in scene units
const POST_L = 96, POST_R = 220, BEAM_Y = 34;
const EYE_Y = FLOOR - 26;

const SVG = `
<defs>
  <pattern id="cw-tiles" width="16" height="16" patternUnits="userSpaceOnUse">
    <rect width="16" height="16" fill="#d9ecf2"/>
    <path d="M0 15.5 H16 M15.5 0 V16" stroke="#bfd9e2" stroke-width="1"/>
  </pattern>
  <linearGradient id="cw-floor" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#7f8b95"/><stop offset="1" stop-color="#66717b"/>
  </linearGradient>
  <linearGradient id="cw-post" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#2d6fb0"/><stop offset=".5" stop-color="#4a8fd0"/><stop offset="1" stop-color="#25609b"/>
  </linearGradient>
  <linearGradient id="cw-sheen" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#bfe6ff" stop-opacity=".9"/><stop offset="1" stop-color="#5fb0e8" stop-opacity=".3"/>
  </linearGradient>
</defs>
<rect width="316" height="196" fill="url(#cw-tiles)"/>
<rect x="0" y="0" width="316" height="14" fill="#c4dde6"/>
<rect x="0" y="${FLOOR}" width="316" height="28" fill="url(#cw-floor)"/>
<rect x="0" y="${FLOOR}" width="316" height="2" fill="#9aa6b0"/>
<rect x="${MID - 34}" y="${FLOOR + 8}" width="68" height="6" rx="2" fill="#4c565f"/>
<path d="M${MID - 30} ${FLOOR + 8} V${FLOOR + 14} M${MID - 20} ${FLOOR + 8} V${FLOOR + 14} M${MID - 10} ${FLOOR + 8} V${FLOOR + 14} M${MID} ${FLOOR + 8} V${FLOOR + 14} M${MID + 10} ${FLOOR + 8} V${FLOOR + 14} M${MID + 20} ${FLOOR + 8} V${FLOOR + 14} M${MID + 30} ${FLOOR + 8} V${FLOOR + 14}" stroke="#2f363d" stroke-width="2"/>
<path d="M14 ${FLOOR + 18} h20 M60 ${FLOOR + 18} h20 M250 ${FLOOR + 18} h20 M292 ${FLOOR + 18} h20" stroke="#e9eef1" stroke-width="3" opacity=".6"/>
`;

export function carwashScene(host: HTMLElement, label: Label, aria: string): Scene {
  const root = makeRoot(host, '0 0 316 196', aria, SVG);

  // pay post at the entrance, behind the car
  const pay = el('g', { class: 'remote', transform: `translate(48 ${FLOOR - 62})` }, root);
  el('rect', { x: -3, y: 14, width: 6, height: 48, fill: '#5b656f' }, pay);
  el('rect', { x: -13, y: -18, width: 26, height: 34, rx: 4, fill: '#20262d', stroke: '#3b444e' }, pay);
  el('rect', { x: -8, y: -13, width: 16, height: 9, rx: 1.5, fill: '#3fd28a', opacity: 0.85 }, pay);
  const payBtn = el('circle', { cy: 6, r: 5, class: 'remote-btn' }, pay);
  el('circle', { cy: 6, r: 5, class: 'ring' }, pay);
  el('text', { y: -24, 'text-anchor': 'middle', class: 'tag' }, pay).textContent = label('BTN');

  // the arch: back post, then the car, then the front post and the beam
  el('rect', { x: POST_R - 6, y: BEAM_Y, width: 12, height: FLOOR - BEAM_Y, fill: 'url(#cw-post)', opacity: 0.55 }, root);

  // soap and rinse fall from the spray bar; the blower pushes air down
  const sprayX = [-36, -18, 0, 18, 36].map((d) => MID + d);
  const soap = el('g', { class: 'spray soap' }, root);
  const rinse = el('g', { class: 'spray rinse' }, root);
  for (const x of sprayX) {
    el('path', { d: `M${x} ${BEAM_Y + 14} L${x - 6} ${FLOOR - 4}` }, soap);
    el('path', { d: `M${x} ${BEAM_Y + 14} L${x + 5} ${FLOOR - 4}` }, rinse);
  }
  const air = el('g', { class: 'air' }, root);
  for (const [i, x] of [MID - 30, MID - 10, MID + 10, MID + 30].entries()) {
    el('path', { d: `M${x} ${BEAM_Y + 22} q6 12 0 24 q-6 12 0 24 q6 12 0 24`, style: `--i:${i}` }, air);
  }

  // the car, front to the right, centred on x = 0
  const car = el('g', { class: 'car' }, root);
  const body = el('g', { class: 'car-body' }, car);
  const F = FLOOR;
  body.innerHTML = `
    <path d="M-54 ${F - 12} Q-57 ${F - 30} -44 ${F - 33} L-30 ${F - 35} L-14 ${F - 56} L20 ${F - 56} L38 ${F - 35} L50 ${F - 32} Q57 ${F - 28} 54 ${F - 12}Z" fill="#e2574c"/>
    <path d="M-10 ${F - 52} L-24 ${F - 36} L-2 ${F - 36} L-2 ${F - 52}Z M3 ${F - 52} L3 ${F - 36} L32 ${F - 36} L18 ${F - 52}Z" fill="#cfe9f5" opacity=".85"/>
    <path d="M-50 ${F - 24} H50" stroke="#b8392f" stroke-width="1.4"/>
    <rect x="48" y="${F - 30}" width="6" height="5" rx="2" fill="#fff3c4"/>
    <rect x="-55" y="${F - 30}" width="4" height="6" rx="1.5" fill="#8f1d16"/>
    <circle cx="-32" cy="${F - 11}" r="11" fill="#0c0e11"/><circle cx="-32" cy="${F - 11}" r="4.5" fill="#9aa6b2"/>
    <circle cx="32" cy="${F - 11}" r="11" fill="#0c0e11"/><circle cx="32" cy="${F - 11}" r="4.5" fill="#9aa6b2"/>`;
  const wet = el('path', {
    d: `M-54 ${F - 12} Q-57 ${F - 30} -44 ${F - 33} L-30 ${F - 35} L-14 ${F - 56} L20 ${F - 56} L38 ${F - 35} L50 ${F - 32} Q57 ${F - 28} 54 ${F - 12}Z`,
    fill: 'url(#cw-sheen)', opacity: 0,
  }, car);
  const foam = el('g', { class: 'foam', opacity: 0 }, car);
  for (const [x, y, r] of [[-12, -58, 7], [2, -60, 8], [16, -57, 6], [-26, -40, 6], [-42, -36, 7], [30, -40, 6], [44, -35, 7], [-50, -24, 5], [52, -24, 5], [-4, -50, 5], [24, -48, 5]]) {
    el('circle', { cx: x, cy: F + y, r, fill: '#fff', stroke: '#f2c4dd', 'stroke-width': 1 }, foam);
  }

  // front post and beam with its spray bar, blower and three lamps
  el('rect', { x: POST_L - 6, y: BEAM_Y, width: 12, height: FLOOR - BEAM_Y, fill: 'url(#cw-post)' }, root);
  el('rect', { x: POST_L - 10, y: BEAM_Y - 8, width: POST_R - POST_L + 20, height: 16, rx: 4, fill: 'url(#cw-post)' }, root);
  el('rect', { x: MID - 42, y: BEAM_Y + 8, width: 84, height: 5, rx: 2, fill: '#3b444e' }, root);
  for (const x of sprayX) el('rect', { x: x - 2, y: BEAM_Y + 12, width: 4, height: 3, fill: '#20262d' }, root);
  const blower = el('g', { class: 'blower', transform: `translate(${MID} ${BEAM_Y + 18})` }, root);
  el('rect', { x: -36, y: -2, width: 72, height: 6, rx: 3, fill: '#5b656f' }, blower);
  const lamp = (x: number, id: string, cls: string) => {
    const l = el('circle', { cx: x, cy: BEAM_Y, r: 4, class: `lamp ${cls}` }, root);
    el('text', { x, y: BEAM_Y - 12, 'text-anchor': 'middle', class: 'tag' }, root).textContent = label(id);
    return l;
  };
  const soapLamp = lamp(MID - 40, 'SOAP', 'pink');
  const rinseLamp = lamp(MID, 'RINSE', 'blue');
  const dryLamp = lamp(MID + 40, 'DRY', '');

  // car eye: emitter on the front post, reflector on the back post
  el('rect', { x: POST_R + 4, y: EYE_Y - 5, width: 5, height: 10, rx: 1, fill: '#c9d2da', stroke: '#5b656f' }, root);
  el('rect', { x: POST_L + 5, y: EYE_Y - 6, width: 9, height: 12, rx: 2, fill: '#0f1216', stroke: '#3b444e' }, root);
  const beam = el('path', { d: `M${POST_L + 14} ${EYE_Y} H${POST_R + 4}`, class: 'eye-beam' }, root);
  const eye = el('circle', { cx: POST_L + 9.5, cy: EYE_Y, r: 2.6, class: 'eye' }, root);
  el('text', { x: POST_L - 10, y: EYE_Y + 3.5, 'text-anchor': 'end', class: 'tag' }, root).textContent = label('CAR');
  const splash = el('g', { class: 'splash' }, root);
  for (const [dx, dy] of [[4, -8], [10, -4], [7, 3], [14, -9], [16, 2]]) el('circle', { cx: POST_L + 10 + dx, cy: EYE_Y + dy, r: 1.8 }, splash);

  function render(v: { carX: number; foam: number; wet: number; splash: boolean }, sig: Signals) {
    car.setAttribute('transform', `translate(${MID + v.carX * U} 0)`);
    foam.setAttribute('opacity', String(v.foam));
    wet.setAttribute('opacity', String(v.wet * 0.55));
    soap.classList.toggle('on', !!sig.SOAP);
    rinse.classList.toggle('on', !!sig.RINSE);
    air.classList.toggle('on', !!sig.DRY);
    soapLamp.classList.toggle('on', !!sig.SOAP);
    rinseLamp.classList.toggle('on', !!sig.RINSE);
    dryLamp.classList.toggle('on', !!sig.DRY);
    eye.classList.toggle('on', !!sig.CAR);
    beam.classList.toggle('on', !!sig.CAR);
    splash.classList.toggle('on', !!v.splash);
    payBtn.classList.toggle('on', !!sig.BTN);
    pay.classList.toggle('pressed', !!sig.BTN);
  }

  const over = BEAM_Y + 56;
  const fail = makeFail(root, {
    noSoap: ['DIRTY', MID, over],
    soapLong: ['FOAM!', MID, over],
    noRinse: ['SOAPY!', MID, over],
    rinseLong: ['SPLASH', MID, over],
    wet: ['DRIP…', MID, over],
    dryLong: ['WHOOSH', MID, over],
    emptyBay: ['WASTE!', MID, over],
    flicker: ['BLINK?!', POST_L + 30, EYE_Y - 34],
  });

  return { root, render, fail };
}
