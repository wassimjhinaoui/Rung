// Pedestrian crossing seen from above: a one-way road, a zebra, lights and a walker.
import { STOP_LINE } from '../../sim/crossing';
import type { Signals } from '../../sim/ladder';
import { el, makeFail, makeRoot, type Label, type Scene } from './svg';

const ROAD_T = 74, ROAD_B = 132;
const LANE = (ROAD_T + ROAD_B) / 2;
const X0 = -20, XS = 340;            // road x = X0 + k * XS
const xOf = (k: number) => X0 + k * XS;
const ZEBRA_L = xOf(STOP_LINE) + 6, ZEBRA_W = 34;
const PED_X = ZEBRA_L + ZEBRA_W / 2;
const CAR_COLORS = ['#c9453b', '#2f7fc1', '#d9a62e', '#3d9a6a'];

const SVG = `
<rect width="316" height="196" fill="#1a2027"/>
<rect x="0" y="${ROAD_T - 22}" width="316" height="22" fill="#2a3038"/>
<rect x="0" y="${ROAD_B}" width="316" height="22" fill="#2a3038"/>
<path d="M0 ${ROAD_T - 22} H316 M0 ${ROAD_B + 22} H316" stroke="#38404a" stroke-width="2"/>
<rect x="0" y="${ROAD_T}" width="316" height="${ROAD_B - ROAD_T}" fill="#14181d"/>
<path d="M0 ${ROAD_T + 2} H316 M0 ${ROAD_B - 2} H316" stroke="#d8dee6" stroke-width="1.5" opacity=".5"/>
${Array.from({ length: 6 }, (_, i) => `<rect x="${ZEBRA_L}" y="${ROAD_T + 5 + i * 9}" width="${ZEBRA_W}" height="5" fill="#d8dee6" opacity=".85"/>`).join('')}
<path d="M${xOf(STOP_LINE) - 2} ${ROAD_T + 3} V${ROAD_B - 3}" stroke="#d8dee6" stroke-width="3"/>
<path d="M14 ${LANE} h18 M60 ${LANE} h18 M220 ${LANE} h18 M266 ${LANE} h18" stroke="#9aa3ad" stroke-width="2" opacity=".35"/>
<path d="M290 ${LANE} l-10 -6 v12z" fill="#9aa3ad" opacity=".35"/>
<g fill="#16301f"><circle cx="30" cy="${ROAD_B + 40}" r="14"/><circle cx="58" cy="${ROAD_B + 44}" r="10"/>
<circle cx="250" cy="${ROAD_T - 44}" r="14"/><circle cx="282" cy="${ROAD_T - 40}" r="11"/></g>
<rect x="0" y="${ROAD_B + 22}" width="316" height="60" fill="#1d2a22" opacity=".7"/>
<rect x="0" y="0" width="316" height="${ROAD_T - 22}" fill="#1d2a22" opacity=".7"/>
`;

export function crossingScene(host: HTMLElement, label: Label, aria: string): Scene {
  const root = makeRoot(host, '0 0 316 196', aria, SVG);

  const cars = el('g', { class: 'cars' }, root);
  const carEls = Array.from({ length: 3 }, (_, i) => {
    const g = el('g', {}, cars);
    g.innerHTML = `
      <path d="M-4 -5 L26 -12 V12 L-4 5Z" fill="url(#xg-beam)" class="beam"/>
      <rect x="-30" y="-9" width="30" height="18" rx="4" fill="${CAR_COLORS[i % 4]}"/>
      <rect x="-21" y="-7" width="12" height="14" rx="2" fill="#0d1116" opacity=".55"/>
      <rect x="-3" y="-8" width="3" height="4" rx="1" fill="#fff3c4"/><rect x="-3" y="4" width="3" height="4" rx="1" fill="#fff3c4"/>`;
    return g;
  });
  root.querySelector('rect')!.insertAdjacentHTML('beforebegin', `<defs><linearGradient id="xg-beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff3c4" stop-opacity=".35"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></linearGradient></defs>`);

  // car traffic light, above the road before the zebra
  const tl = el('g', { transform: `translate(${xOf(STOP_LINE) - 30} ${ROAD_B + 6})` }, root);
  el('rect', { x: -8, y: -4, width: 16, height: 44, rx: 4, fill: '#0c0f13', stroke: '#3b444e' }, tl);
  const red = el('circle', { cy: 5, r: 5, class: 'tl red' }, tl);
  const yellow = el('circle', { cy: 18, r: 5, class: 'tl yellow' }, tl);
  const green = el('circle', { cy: 31, r: 5, class: 'tl green' }, tl);

  // walk light on the far kerb, facing the walker; button on the near kerb
  const wl = el('g', { transform: `translate(${ZEBRA_L + ZEBRA_W + 18} ${ROAD_T - 22})` }, root);
  el('rect', { x: -8, y: 0, width: 16, height: 18, rx: 3, fill: '#0c0f13', stroke: '#3b444e' }, wl);
  const walk = el('path', { d: 'M0 3 a2 2 0 1 1 0.01 0 M0 7 v5 l-3 4 M0 12 l3 4 M-3 9 h6', class: 'walker' }, wl);
  el('text', { x: 12, y: 13, class: 'tag' }, wl).textContent = label('WALK');
  const btn = el('g', { transform: `translate(${ZEBRA_L + ZEBRA_W + 14} ${ROAD_B + 14})` }, root);
  el('rect', { x: -6, y: -7, width: 12, height: 14, rx: 2, fill: '#d9a62e' }, btn);
  const btnLamp = el('circle', { r: 3, class: 'lamp' }, btn);

  // the pedestrian, seen from above
  const ped = el('g', { class: 'ped' }, root);
  el('circle', { r: 6, fill: '#c96b4b' }, ped);
  el('circle', { r: 3.2, fill: '#2a1d16' }, ped);

  const night = el('rect', { width: 316, height: 196, class: 'night' }, root);

  function render(v: { G: boolean; Y: boolean; R: boolean; WALK: boolean; cars: number[]; night: boolean; ped: string; pedK: number }, sig: Signals) {
    v.cars.forEach((k, i) => carEls[i].setAttribute('transform', `translate(${xOf(k)} ${LANE})`));
    red.classList.toggle('on', !!sig.RED);
    yellow.classList.toggle('on', !!sig.YELLOW);
    green.classList.toggle('on', !!sig.GREEN);
    walk.classList.toggle('on', !!sig.WALK);
    btnLamp.classList.toggle('on', !!sig.BTN);
    night.classList.toggle('on', v.night);
    root.classList.toggle('is-night', v.night);
    const startY = ROAD_B + 12, endY = ROAD_T - 12;
    ped.style.display = v.ped === 'none' ? 'none' : '';
    const y = v.ped === 'waiting' ? startY : startY + (endY - startY) * v.pedK;
    ped.setAttribute('transform', `translate(${PED_X + (v.ped === 'waiting' ? 8 : 0)} ${y})`);
    ped.classList.toggle('done', v.ped === 'done');
  }

  const fail = makeFail(root, {
    dark: ['…?', xOf(STOP_LINE) - 22, ROAD_B + 62],
    twoLights: ['?!', xOf(STOP_LINE) - 22, ROAD_B + 62],
    noYellow: ['SCREECH', 90, ROAD_T + 20],
    notRed: ['?', xOf(STOP_LINE) - 22, ROAD_B + 62],
    walkOnGreen: ['AAH!', PED_X + 20, ROAD_B + 30],
    pedHit: ['HONK!', PED_X, ROAD_T + 20],
    gaveUp: ['ugh.', PED_X + 10, ROAD_B + 34],
    jam: ['HONK HONK', 90, ROAD_T + 20],
    nightWrong: ['?', xOf(STOP_LINE) - 22, ROAD_B + 62],
    noBlink: ['zzz', xOf(STOP_LINE) - 22, ROAD_B + 62],
  });

  return { root, render, fail };
}
