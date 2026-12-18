// Sorter, seen from above: the belt runs left to right, the height eye sits
// upstream, and the air cylinder below the belt pushes tall boxes up into the bin.
import { PUSH_X, TALL_X, type Box } from '../../sim/sorter';
import type { Signals } from '../../sim/ladder';
import { el, makeFail, makeRoot, type Label, type Scene } from './svg';

const BX = 14, BL = 262, BY = 100, BH = 34;   // belt: left edge, length, centre line, width
const BOX = 18;
const PX = BX + PUSH_X * BL, TX = BX + TALL_X * BL;
const BIN_Y = 16, BIN_H = 40;
const CYL_Y = BY + BH / 2 + 24;               // cylinder body top
const ROD_REACH = BH + 22;                    // plate travel from home to fully out

const SVG = `
<defs>
  <pattern id="so-floor" width="24" height="24" patternUnits="userSpaceOnUse">
    <rect width="24" height="24" fill="#dfe4e8"/><path d="M0 0H24V24" fill="none" stroke="#cfd6dc"/>
  </pattern>
</defs>
<rect width="316" height="196" fill="url(#so-floor)"/>
<rect x="${PX - 34}" y="${BIN_Y}" width="68" height="${BIN_H}" rx="3" fill="#8b6a45" stroke="#5e4429" stroke-width="2"/>
<rect x="${PX - 30}" y="${BIN_Y + 4}" width="60" height="${BIN_H - 8}" rx="2" fill="#6e5236"/>
<path d="M${BX + BL} ${BY - BH / 2 + 4} l18 ${BH / 2 - 4} l-18 ${BH / 2 - 4}" fill="#c3cbd2" stroke="#8a96a2"/>
`;

export function sorterScene(host: HTMLElement, label: Label, aria: string): Scene {
  const root = makeRoot(host, '0 0 316 196', aria, SVG);
  const binBoxes = el('g', {}, root);

  // belt
  const belt = el('g', { class: 'belt' }, root);
  el('rect', { x: BX, y: BY - BH / 2, width: BL, height: BH, rx: 4, fill: '#3a434c' }, belt);
  el('path', { d: `M${BX + 6} ${BY - BH / 2 + 4} H${BX + BL - 6} M${BX + 6} ${BY + BH / 2 - 4} H${BX + BL - 6}`, class: 'belt-marks' }, belt);
  const beltLamp = el('circle', { cx: 30, cy: BY + BH / 2 + 12, r: 3.4, class: 'lamp' }, root);
  el('text', { x: 37, y: BY + BH / 2 + 15.5, class: 'tag' }, root).textContent = label('BELT');

  // height eye: posts on both sides of the belt, beam across
  el('rect', { x: TX - 3, y: BY - BH / 2 - 10, width: 6, height: 8, rx: 1, fill: '#0f1216' }, root);
  el('rect', { x: TX - 3, y: BY + BH / 2 + 2, width: 6, height: 8, rx: 1, fill: '#0f1216' }, root);
  const tallBeam = el('path', { d: `M${TX} ${BY - BH / 2 - 2} V${BY + BH / 2 + 2}`, class: 'eye-beam' }, root);
  const tallLamp = el('circle', { cx: TX, cy: BY - BH / 2 - 6, r: 2.2, class: 'eye' }, root);
  el('text', { x: TX, y: BY - BH / 2 - 14, 'text-anchor': 'middle', class: 'tag' }, root).textContent = label('TALL');

  // box eye at the pusher, on the bin side
  el('rect', { x: PX + 36, y: BY - BH / 2 - 10, width: 8, height: 7, rx: 1, fill: '#0f1216' }, root);
  const boxBeam = el('path', { d: `M${PX + 36} ${BY - BH / 2 - 6} L${PX} ${BY}`, class: 'eye-beam' }, root);
  const boxLamp = el('circle', { cx: PX + 40, cy: BY - BH / 2 - 6.5, r: 2.2, class: 'eye' }, root);
  el('text', { x: PX + 48, y: BY - BH / 2 - 3, class: 'tag' }, root).textContent = label('EYE');

  // boxes on the belt
  const boxes = el('g', {}, root);
  const pool: SVGGElement[] = [];
  const box = (parent: Element) => {
    const g = el('g', {}, parent);
    g.innerHTML = `<rect class="so-shadow" x="${-BOX / 2 + 3}" y="${-BOX / 2 + 3}" width="${BOX}" height="${BOX}" rx="2" fill="#000" opacity=".28"/>
      <rect class="so-box" x="${-BOX / 2}" y="${-BOX / 2}" width="${BOX}" height="${BOX}" rx="2"/>
      <path class="so-tape" d="M${-BOX / 2} 0 H${BOX / 2}"/>`;
    return g;
  };

  // the air cylinder: body below the belt, rod and plate reaching up across it
  const cyl = el('g', {}, root);
  const rod = el('rect', { x: PX - 3, y: 0, width: 6, height: 0, fill: '#c3cbd2', stroke: '#6b7682' }, cyl);
  const plate = el('rect', { x: PX - 15, y: 0, width: 30, height: 6, rx: 1.5, fill: '#e9eef2', stroke: '#5b656f', 'stroke-width': 1.5 }, cyl);
  el('rect', { x: PX - 11, y: CYL_Y, width: 22, height: 38, rx: 3, fill: '#2f6fb3', stroke: '#1d4a7a', 'stroke-width': 1.5 }, cyl);
  const inLamp = el('circle', { cx: PX + 17, cy: CYL_Y + 30, r: 3, class: 'lamp' }, root);
  el('text', { x: PX + 23, y: CYL_Y + 33.5, class: 'tag' }, root).textContent = label('IN');
  const outLamp = el('circle', { cx: PX + 17, cy: CYL_Y + 6, r: 3, class: 'lamp' }, root);
  el('text', { x: PX + 23, y: CYL_Y + 9.5, class: 'tag' }, root).textContent = label('OUT');
  const pushLamp = el('circle', { cx: PX - 17, cy: CYL_Y + 18, r: 3, class: 'lamp blue' }, root);
  el('text', { x: PX - 23, y: CYL_Y + 21.5, 'text-anchor': 'end', class: 'tag' }, root).textContent = label('PUSH');

  // air supply and alarm beacon
  const air = el('g', { transform: `translate(30 ${CYL_Y + 16})` }, root);
  el('circle', { r: 11, fill: '#f4f6f8', stroke: '#5b656f', 'stroke-width': 1.5 }, air);
  const needle = el('path', { d: 'M0 0 L0 -8', stroke: '#c41e3a', 'stroke-width': 2, 'stroke-linecap': 'round' }, air);
  el('text', { x: 16, y: 4, class: 'tag' }, air).textContent = 'Air';
  const beacon = el('g', { transform: 'translate(290 26)' }, root);
  el('rect', { x: -9, y: 8, width: 18, height: 6, rx: 1.5, fill: '#5b656f' }, beacon);
  const alarmLamp = el('path', { d: 'M-8 8 V-2 A8 8 0 0 1 8 -2 V8 Z', class: 'lamp trip' }, beacon);
  el('text', { x: 0, y: 26, 'text-anchor': 'middle', class: 'tag' }, beacon).textContent = label('ALARM');

  const inBin: SVGGElement[] = [];

  function render(v: { boxes: Box[]; rod: number; binTall: number; belt: boolean; air: boolean }, sig: Signals) {
    const shown = v.boxes.filter((b) => b.x > -0.04 && b.x < 1.06);
    while (pool.length < shown.length) pool.push(box(boxes));
    pool.forEach((g, i) => {
      const b = shown[i];
      g.style.display = b ? '' : 'none';
      if (!b) return;
      g.setAttribute('transform', `translate(${BX + b.x * BL} ${BY})${b.tall ? ' scale(1.12)' : ''}`);
      g.classList.toggle('tall', b.tall);
    });
    // tall boxes already in the bin: a row of up to six
    const n = Math.min(v.binTall, 6);
    while (inBin.length < n) inBin.push(box(binBoxes));
    inBin.forEach((g, i) => {
      g.style.display = i < n ? '' : 'none';
      g.classList.add('tall');
      g.setAttribute('transform', `translate(${PX - 20 + (i % 3) * 20} ${BIN_Y + 12 + Math.floor(i / 3) * 16}) scale(.8)`);
    });
    const plateY = BY + BH / 2 + 4 - v.rod * ROD_REACH;
    plate.setAttribute('y', String(plateY));
    rod.setAttribute('y', String(plateY + 6));
    rod.setAttribute('height', String(Math.max(0, CYL_Y - plateY - 6)));
    needle.setAttribute('transform', `rotate(${v.air ? 50 : -60})`);
    belt.classList.toggle('moving', !!sig.BELT);
    beltLamp.classList.toggle('on', !!sig.BELT);
    tallLamp.classList.toggle('on', !!sig.TALL);
    tallBeam.classList.toggle('on', !!sig.TALL);
    boxLamp.classList.toggle('on', !!sig.EYE);
    boxBeam.classList.toggle('on', !!sig.EYE);
    inLamp.classList.toggle('on', !!sig.IN);
    outLamp.classList.toggle('on', !!sig.OUT);
    pushLamp.classList.toggle('on', !!sig.PUSH);
    alarmLamp.classList.toggle('on', !!sig.ALARM);
  }

  const fail = makeFail(root, {
    missed: ['MISSED!', PX + 40, BY + 4],
    jam: ['CLUNK', PX, BY - 30],
    wrongBox: ['NOT THAT ONE', PX, BIN_Y + BIN_H + 16],
    idle: ['…zzz', 120, BY - 34],
    noAlarm: ['?!', 270, 60],
    falseAlarm: ['?!', 270, 60],
  });

  return { root, render, fail };
}
