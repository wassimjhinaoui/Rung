// Sump pumps: a cut-away pit under the street. Rain runs in from a drain on
// the left; two pumps on the floor push it up their pipes to the right.
// Floats hang on the left wall. A tripped pump shows a red lamp.
import { HI_AT, HIHI_AT, LO_AT } from '../../sim/sump';
import type { Signals } from '../../sim/ladder';
import { el, makeFail, makeRoot, type Label, type Scene } from './svg';

const GROUND = 46;
const PX = 84, PW = 150, PY = 56, PH = 112; // pit inside
const yOf = (level: number) => PY + PH - level * PH;
const PUMPS = [{ x: PX + 42, id: 'P1', f: 'F1' }, { x: PX + 108, id: 'P2', f: 'F2' }] as const;

const SVG = `
<defs>
  <clipPath id="sp-pit"><rect x="${PX}" y="${PY}" width="${PW}" height="${PH}"/></clipPath>
  <pattern id="sp-soil" width="14" height="14" patternUnits="userSpaceOnUse">
    <rect width="14" height="14" fill="#a88a68"/><circle cx="4" cy="5" r="1.3" fill="#94775a"/><circle cx="11" cy="11" r="1" fill="#94775a"/>
  </pattern>
</defs>
<rect class="sky" width="316" height="${GROUND}"/>
<rect y="${GROUND}" width="316" height="${196 - GROUND}" fill="url(#sp-soil)"/>
<rect y="${GROUND - 5}" width="316" height="7" fill="#7b8794"/>
<rect x="${PX - 8}" y="${PY - 12}" width="${PW + 16}" height="${PH + 20}" fill="#b9c0c6"/>
<rect x="${PX}" y="${PY}" width="${PW}" height="${PH}" fill="#e3e7ea"/>
<rect x="${PX - 12}" y="${GROUND - 7}" width="${PW + 24}" height="6" rx="1" fill="#59636e"/>
<!-- the drain that brings rain in from the street -->
<path d="M0 ${GROUND + 14} H${PX + 6}" stroke="#6d7782" stroke-width="9"/>
`;

export function sumpScene(host: HTMLElement, label: Label, aria: string): Scene {
  const root = makeRoot(host, '0 0 316 196', aria, SVG);

  // rain: two sets of streaks, the second only in a storm
  const rain = el('g', { class: 'rain' }, root);
  for (let i = 0; i < 22; i++) {
    const x = 6 + i * 14.5, y = (i * 7) % 30;
    el('path', { d: `M${x} ${y} l-3 9`, class: i % 2 ? 'drop heavy' : 'drop' }, rain);
  }
  const cloud = el('path', { class: 'cloud', d: 'M20 16 a10 10 0 0 1 18 -6 a12 12 0 0 1 22 2 a9 9 0 0 1 4 17 H22 a8 8 0 0 1 -2 -13 Z' }, root);

  // water in the pit, and the stream falling from the drain
  const pit = el('g', { 'clip-path': 'url(#sp-pit)' }, root);
  const water = el('rect', { x: PX, width: PW, class: 'water' }, pit);
  const inflow = el('path', { d: `M${PX + 7} ${GROUND + 18} q6 8 4 ${PH}`, class: 'inflow' }, pit);

  // floats on the left wall, labels outside the pit
  const float = (at: number, id: string) => {
    const y = yOf(at);
    el('path', { d: `M${PX} ${y} h10`, stroke: '#59636e', 'stroke-width': 1.5 }, root);
    const lamp = el('circle', { cx: PX + 13, cy: y, r: 3.4, class: 'lamp' }, root);
    el('text', { x: PX - 12, y: y + 3.5, 'text-anchor': 'end', class: 'tag on-soil' }, root).textContent = label(id);
    return lamp;
  };
  const lamps = { LO: float(LO_AT, 'LO'), HI: float(HI_AT, 'HI'), HIHI: float(HIHI_AT, 'HIHI') };

  // pumps: body on the floor, impeller, a pipe up and out to the right
  const pumps = PUMPS.map((p, i) => {
    const pipeTop = 22 + i * 10;
    const pipe = `M${p.x} ${PY + PH - 26} V${pipeTop} H316`;
    el('path', { d: pipe, fill: 'none', stroke: '#59636e', 'stroke-width': 8, 'stroke-linejoin': 'round' }, root);
    const flow = el('path', { d: pipe, class: 'pipeflow' }, root);
    const g = el('g', { class: 'pump', transform: `translate(${p.x} ${PY + PH - 14})` }, root);
    el('rect', { x: -15, y: -14, width: 30, height: 26, rx: 5, fill: '#2f6fdb' }, g);
    const imp = el('g', {}, g);
    for (let k = 0; k < 4; k++) el('path', { d: 'M0 0 L0 -8', stroke: '#e7effc', 'stroke-width': 3, 'stroke-linecap': 'round', transform: `rotate(${k * 90})` }, imp);
    el('circle', { r: 2.5, fill: '#e7effc' }, g);
    // name and trip lamp under the pit
    const tag = el('g', { transform: `translate(${p.x} ${PY + PH + 12})` }, root);
    const trip = el('circle', { cx: -22, cy: -1, r: 3.4, class: 'lamp trip' }, tag);
    el('text', { x: -16, y: 2.5, class: 'tag on-soil' }, tag).textContent = label(p.id);
    return { g, imp, flow, trip };
  });

  function render(v: { level: number; spin1: number; spin2: number; storm: boolean; f1: boolean; f2: boolean }, sig: Signals) {
    const top = yOf(v.level);
    water.setAttribute('y', String(top));
    water.setAttribute('height', String(PY + PH - top + 1));
    root.classList.toggle('storm', v.storm);
    rain.classList.toggle('on', true);
    cloud.classList.toggle('dark', v.storm);
    inflow.classList.toggle('heavy', v.storm);
    lamps.LO.classList.toggle('on', !!sig.LO);
    lamps.HI.classList.toggle('on', !!sig.HI);
    lamps.HIHI.classList.toggle('on', !!sig.HIHI);
    lamps.HIHI.classList.toggle('amber', true);
    const tripped = [v.f1, v.f2];
    const spins = [v.spin1, v.spin2];
    pumps.forEach((p, i) => {
      const asked = !!sig[PUMPS[i].id];
      const running = asked && !tripped[i];
      p.g.classList.toggle('on', running);
      p.g.classList.toggle('dead', asked && tripped[i]);
      p.imp.setAttribute('transform', `rotate(${spins[i].toFixed(1)})`);
      p.flow.classList.toggle('on', running);
      p.trip.classList.toggle('on', tripped[i]);
    });
  }

  const fail = makeFail(root, {
    flood: ['SPLOSH', PX + PW / 2, 34],
    overwhelmed: ['TOO MUCH!', PX + PW / 2, 34],
    dryRun: ['GRRRK', PX + PW / 2, PY + 70],
    twoPumps: ['×2', PX + PW / 2, PY + 60],
    sameOne: ['RUST…', PX + PW / 2, PY + 60],
    deadPump: ['IT\'S TRIPPED!', PX + PW / 2, PY + 50],
  });

  return { root, render, fail };
}
