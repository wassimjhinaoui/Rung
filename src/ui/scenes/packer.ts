// Box packer on a bright factory floor: belt, chute eye, crate, control panel.
import { CRATE_SIZE, FALL_TIME } from '../../sim/packer';
import type { Signals } from '../../sim/ladder';
import { el, makeFail, makeRoot, type Label, type Scene } from './svg';

const BX = 30, BL = 196, BY = 108;   // belt from BX to BX+BL, top at BY
const BOX = 20;
const CHUTE_X = BX + BL + 14;
const CRATE_X = CHUTE_X - 30, CRATE_W = 60, CRATE_TOP = 142, FLOOR = 184;

const SVG = `
<defs>
  <linearGradient id="pk-wall" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#e3e8ec"/><stop offset="1" stop-color="#d0d8de"/>
  </linearGradient>
  <pattern id="pk-belt" width="10" height="6" patternUnits="userSpaceOnUse">
    <rect width="10" height="6" fill="#d6dde2"/><rect width="2" height="6" fill="#c5ced5"/>
  </pattern>
</defs>
<rect width="316" height="196" fill="url(#pk-wall)"/>
<g opacity=".5">
  <rect x="20" y="12" width="60" height="34" rx="2" fill="#bfe0f2" stroke="#8794a6"/>
  <rect x="96" y="12" width="60" height="34" rx="2" fill="#bfe0f2" stroke="#8794a6"/>
  <path d="M50 12 V46 M126 12 V46 M20 29 H80 M96 29 H156" stroke="#8794a6"/>
</g>
<path d="M0 ${FLOOR} H316" stroke="#7d8893" stroke-width="2"/>
<rect x="0" y="${FLOOR}" width="316" height="20" fill="#9aa3ab"/>
<path d="M${BX + 14} ${BY + 14} V${FLOOR} M${BX + BL - 14} ${BY + 14} V${FLOOR}" stroke="#5b656f" stroke-width="6"/>
`;

export function packerScene(host: HTMLElement, label: Label, aria: string): Scene {
  const root = makeRoot(host, '0 0 316 196', aria, SVG);

  // belt
  const belt = el('g', { class: 'belt' }, root);
  el('rect', { x: BX, y: BY, width: BL, height: 12, rx: 6, fill: '#3a434c', class: 'belt-surface' }, belt);
  el('path', { d: `M${BX + 8} ${BY + 1.5} H${BX + BL - 8} M${BX + 8} ${BY + 10.5} H${BX + BL - 8}`, class: 'belt-marks' }, belt);
  const rollers = [BX + 6, BX + BL - 6].map((x) => {
    const g = el('g', { transform: `translate(${x} ${BY + 6})` }, belt);
    const r = el('g', { class: 'roller' }, g);
    el('circle', { r: 6, fill: '#4a545e', stroke: '#8a96a2' }, r);
    el('path', { d: 'M-5 0 H5 M0 -5 V5', stroke: '#8a96a2' }, r);
    return r;
  });
  const beltLamp = el('circle', { cx: BX + BL / 2, cy: BY + 24, r: 3, class: 'lamp' }, root);
  el('text', { x: BX + BL / 2 + 7, y: BY + 27, class: 'tag' }, root).textContent = label('BELT');

  // crate, the boxes in it, and the boxes on the belt
  const crateBoxes = el('g', {}, root);
  el('path', { d: `M${CRATE_X} ${CRATE_TOP} V${FLOOR} H${CRATE_X + CRATE_W} V${CRATE_TOP}`, fill: 'none', stroke: '#a7774a', 'stroke-width': 4 }, root);
  el('path', { d: `M${CRATE_X} ${CRATE_TOP + 14} H${CRATE_X + CRATE_W} M${CRATE_X} ${CRATE_TOP + 28} H${CRATE_X + CRATE_W}`, stroke: '#7a5634', 'stroke-width': 2, opacity: 0.6 }, root);
  const boxes = el('g', {}, root);
  const box = (parent: Element) => {
    const g = el('g', {}, parent);
    g.innerHTML = `<rect x="${-BOX / 2}" y="${-BOX}" width="${BOX}" height="${BOX}" rx="1.5" fill="#c99a63" stroke="#8b6238"/>
      <path d="M${-BOX / 2} ${-BOX / 2 - 2} H${BOX / 2}" stroke="#a87a48" stroke-width="3"/>`;
    return g;
  };

  // chute eye: a beam across the gap between belt and crate
  el('rect', { x: CHUTE_X - 26, y: CRATE_TOP - 16, width: 6, height: 8, rx: 1, fill: '#0f1216', stroke: '#3b444e' }, root);
  el('rect', { x: CHUTE_X + 20, y: CRATE_TOP - 16, width: 6, height: 8, rx: 1, fill: '#0f1216', stroke: '#3b444e' }, root);
  const beam = el('path', { d: `M${CHUTE_X - 20} ${CRATE_TOP - 12} H${CHUTE_X + 20}`, class: 'eye-beam' }, root);
  const eyeLamp = el('circle', { cx: CHUTE_X - 23, cy: CRATE_TOP - 12, r: 2.2, class: 'eye' }, root);
  el('text', { x: CHUTE_X + 30, y: CRATE_TOP - 9, class: 'tag' }, root).textContent = label('EYE');

  // control panel on the wall
  const panel = el('g', { transform: 'translate(164 14)' }, root);
  el('rect', { width: 146, height: 50, rx: 4, fill: '#f4f6f8', stroke: '#8794a6' }, panel);
  const btn = (x: number, id: string, cls: string) => {
    el('circle', { cx: x, cy: 18, r: 7, class: `pbtn ${cls}` }, panel);
    const lamp = el('circle', { cx: x, cy: 18, r: 7, class: 'pbtn-lit' }, panel);
    el('text', { x, y: 40, 'text-anchor': 'middle', class: 'tag panel-tag' }, panel).textContent = label(id);
    return lamp;
  };
  const startB = btn(20, 'START', 'g');
  const stopB = btn(56, 'STOP', 'r');
  const nextB = btn(92, 'NEXT', 'b');
  const fullLamp = el('circle', { cx: 127, cy: 18, r: 5, class: 'lamp amber' }, panel);
  el('text', { x: 127, y: 40, 'text-anchor': 'middle', class: 'tag panel-tag' }, panel).textContent = label('FULL');

  const pool: SVGGElement[] = [];
  const crate: SVGGElement[] = [];

  function render(v: { boxes: number[]; falling: number[]; inCrate: number; belt: boolean; full: boolean }, sig: Signals) {
    const all = [
      ...v.boxes.map((b) => [BX + b * BL, BY] as const),
      ...v.falling.map((f) => {
        const k = f / FALL_TIME;
        return [BX + BL + 6 + k * 8, BY + k * k * (FLOOR - 4 - BY)] as const;
      }),
    ];
    while (pool.length < all.length) pool.push(box(boxes));
    pool.forEach((g, i) => {
      g.style.display = i < all.length ? '' : 'none';
      if (i < all.length) g.setAttribute('transform', `translate(${all[i][0]} ${all[i][1]})`);
    });
    // boxes already in the crate: two side by side, then stacked
    const n = Math.min(v.inCrate, 5);
    while (crate.length < n) crate.push(box(crateBoxes));
    crate.forEach((g, i) => {
      g.style.display = i < n ? '' : 'none';
      const col = i % 2, row = Math.floor(i / 2);
      g.setAttribute('transform', `translate(${CRATE_X + 17 + col * 26} ${FLOOR - 2 - row * (BOX + 1)})${i >= CRATE_SIZE ? ' rotate(-12)' : ''}`);
    });
    belt.classList.toggle('moving', !!sig.BELT);
    rollers.forEach((r) => r.classList.toggle('moving', !!sig.BELT));
    beltLamp.classList.toggle('on', !!sig.BELT);
    eyeLamp.classList.toggle('on', !!sig.EYE);
    beam.classList.toggle('on', !!sig.EYE);
    startB.classList.toggle('on', !!sig.START);
    stopB.classList.toggle('on', !!sig.STOP);
    nextB.classList.toggle('on', !!sig.NEXT);
    fullLamp.classList.toggle('on', !!sig.FULL);
  }

  const fail = makeFail(root, {
    overflow: ['CRUNCH', CRATE_X + CRATE_W / 2, CRATE_TOP - 26],
    stopIgnored: ['HEY!', 120, BY - 22],
    beltIdle: ['…zzz', 120, BY - 22],
    halfEmpty: ['?', CRATE_X + CRATE_W / 2, CRATE_TOP - 26],
    noFull: ['?!', 250, 76],
    falseFull: ['?!', 250, 76],
  });

  return { root, render, fail };
}
