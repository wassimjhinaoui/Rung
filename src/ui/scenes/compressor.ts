// Air compressor in a workshop: motor and pump on the floor, a receiver tank with
// its gauge and safety valve, a pressure transmitter wired to the control panel,
// and an air tool on the hose.
import type { Signals } from '../../sim/ladder';
import { el, makeFail, makeRoot, type Label, type Scene } from './svg';

const FLOOR = 174;
const TX = 150, TW = 62, TTOP = 54;          // receiver tank
const GX = TX + TW / 2, GY = 112, GR = 21;   // gauge
const SX = TX + TW + 16, SY = 40;            // transmitter on the outlet pipe
const PANEL_X = 244, PANEL_Y = 12;

// gauge sweep: 0 bar at -135 degrees, 10 bar at +135
const angle = (bar: number) => -135 + (Math.max(0, Math.min(10, bar)) / 10) * 270;
const polar = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [GX + r * Math.cos(a), GY + r * Math.sin(a)];
};
const arc = (from: number, to: number, r: number) => {
  const [x1, y1] = polar(angle(from), r);
  const [x2, y2] = polar(angle(to), r);
  return `M${x1} ${y1}A${r} ${r} 0 ${angle(to) - angle(from) > 180 ? 1 : 0} 1 ${x2} ${y2}`;
};

const SVG = `
<defs>
  <linearGradient id="cp-wall" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#e8ebe6"/><stop offset="1" stop-color="#d5dad3"/>
  </linearGradient>
  <linearGradient id="cp-tank" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#b8322c"/><stop offset=".45" stop-color="#e2574c"/><stop offset="1" stop-color="#a02a25"/>
  </linearGradient>
</defs>
<rect width="316" height="196" fill="url(#cp-wall)"/>
<rect x="0" y="${FLOOR}" width="316" height="22" fill="#9aa39a"/>
<path d="M0 ${FLOOR}H316" stroke="#76806f" stroke-width="2"/>
<rect x="${TX}" y="${TTOP}" width="${TW}" height="${FLOOR - TTOP - 6}" rx="26" fill="url(#cp-tank)" stroke="#7a1f1b" stroke-width="1.5"/>
<path d="M${TX + 10} ${FLOOR - 6}V${FLOOR} M${TX + TW - 10} ${FLOOR - 6}V${FLOOR}" stroke="#4b524a" stroke-width="5"/>
<path d="M${GX} ${TTOP}V${SY} H${SX + 40}" fill="none" stroke="#7d8790" stroke-width="5" stroke-linejoin="round"/>
<path d="M118 132 H${TX}" stroke="#7d8790" stroke-width="5"/>
<path d="M${TX + TW} 156 C 240 156 236 150 262 150" fill="none" stroke="#2f3b46" stroke-width="3.5"/>
`;

export function compressorScene(host: HTMLElement, label: Label, aria: string): Scene {
  const root = makeRoot(host, '0 0 316 196', aria, SVG);

  // motor and pump, on a skid
  el('rect', { x: 14, y: FLOOR - 10, width: 108, height: 10, rx: 2, fill: '#4b524a' }, root);
  el('rect', { x: 20, y: 120, width: 50, height: 44, rx: 6, fill: '#2f6fb3', stroke: '#1d4a7a', 'stroke-width': 1.5 }, root);
  const fanG = el('g', { transform: 'translate(45 142)' }, root);
  const fan = el('g', { class: 'roller' }, fanG);
  el('circle', { r: 13, fill: '#1d4a7a' }, fan);
  el('path', { d: 'M0 -11V11M-11 0H11M-8 -8L8 8M-8 8L8 -8', stroke: '#9cc4ea', 'stroke-width': 2 }, fan);
  el('rect', { x: 76, y: 112, width: 42, height: 52, rx: 4, fill: '#5b656f', stroke: '#3a434c' }, root);
  el('path', { d: 'M80 112V104H114V112 M84 104V98H110V104', fill: '#7d8790', stroke: '#3a434c' }, root);
  const compLamp = el('circle', { cx: 45, cy: 112, r: 3.4, class: 'lamp' }, root);
  el('text', { x: 52, y: 108, class: 'tag' }, root).textContent = label('COMP');

  // safety valve on the tank top
  el('rect', { x: GX + 10, y: TTOP - 10, width: 8, height: 12, rx: 1.5, fill: '#c9a227', stroke: '#7a6014' }, root);
  const steam = el('path', { d: `M${GX + 14} ${TTOP - 12} q -6 -8 0 -16 q 6 -8 0 -16`, class: 'cp-steam' }, root);

  // gauge on the tank: shows the real pressure, whatever the wire does
  el('circle', { cx: GX, cy: GY, r: GR + 3, fill: '#3a434c' }, root);
  el('circle', { cx: GX, cy: GY, r: GR, fill: '#f7f8f5' }, root);
  el('path', { d: arc(6, 8, GR - 4), stroke: '#22a55b', 'stroke-width': 4, fill: 'none' }, root);
  el('path', { d: arc(9.5, 10, GR - 4), stroke: '#d6402f', 'stroke-width': 4, fill: 'none' }, root);
  el('path', { d: arc(0, 4, GR - 4), stroke: '#e0a526', 'stroke-width': 4, fill: 'none' }, root);
  const needle = el('path', { d: `M${GX} ${GY + 3}V${GY - GR + 5}`, stroke: '#1a1f24', 'stroke-width': 2, 'stroke-linecap': 'round' }, root);
  el('circle', { cx: GX, cy: GY, r: 2.6, fill: '#1a1f24' }, root);
  el('text', { x: GX, y: GY + 14, 'text-anchor': 'middle', class: 'cp-unit' }, root).textContent = 'bar';

  // pressure transmitter and its wire to the panel
  el('rect', { x: SX - 7, y: SY - 22, width: 14, height: 18, rx: 2.5, fill: '#e9eef2', stroke: '#5b656f', 'stroke-width': 1.2 }, root);
  el('path', { d: `M${SX} ${SY - 4}V${SY - 2}`, stroke: '#5b656f', 'stroke-width': 3 }, root);
  el('text', { x: SX - 10, y: SY - 26, 'text-anchor': 'end', class: 'tag' }, root).textContent = label('P');
  const wireA = el('path', { d: `M${SX} ${SY - 22} V${SY - 30} H${(SX + PANEL_X) / 2 - 3}`, class: 'cp-wire' }, root);
  const wireB = el('path', { d: `M${(SX + PANEL_X) / 2 + 3} ${SY - 30} H${PANEL_X}`, class: 'cp-wire' }, root);
  const spark = el('path', { d: `M${(SX + PANEL_X) / 2} ${SY - 36} l-3 5 h5 l-3 6`, class: 'cp-spark' }, root);

  // control panel: what the PLC reads, compressor and fault lamps
  const panel = el('g', { transform: `translate(${PANEL_X} ${PANEL_Y})` }, root);
  el('rect', { width: 66, height: 70, rx: 4, fill: '#f4f6f8', stroke: '#8794a6' }, panel);
  el('rect', { x: 6, y: 6, width: 54, height: 20, rx: 2, fill: '#122019' }, panel);
  const readout = el('text', { x: 33, y: 20.5, 'text-anchor': 'middle', class: 'cp-lcd' }, panel);
  const faultLamp = el('circle', { cx: 16, cy: 42, r: 6, class: 'lamp trip' }, panel);
  el('text', { x: 16, y: 61, 'text-anchor': 'middle', class: 'tag panel-tag' }, panel).textContent = label('FAULT');
  const runLamp = el('circle', { cx: 48, cy: 42, r: 6, class: 'lamp' }, panel);
  el('text', { x: 48, y: 61, 'text-anchor': 'middle', class: 'tag panel-tag' }, panel).textContent = label('COMP');

  // air tool on the hose, with puffs while it works
  const tool = el('g', { transform: `translate(262 150)` }, root);
  el('path', { d: 'M0 -6H30V6H14L10 18H2L6 6H0Z', fill: '#f0b429', stroke: '#8a6110', 'stroke-width': 1.2 }, tool);
  el('rect', { x: 30, y: -3, width: 10, height: 6, fill: '#5b656f' }, tool);
  const puffs = el('g', { class: 'cp-puffs' }, tool);
  [0, 1, 2].forEach((i) => el('circle', { cx: 46 + i * 6, cy: -2 - i * 3, r: 3 + i, class: `cp-puff p${i}` }, puffs));

  function render(v: { p: number; comp: boolean; broken: boolean; use: number; reading: number }, sig: Signals) {
    needle.setAttribute('transform', `rotate(${angle(v.p)} ${GX} ${GY})`);
    readout.textContent = `${v.reading.toFixed(1)} bar`;
    readout.classList.toggle('bad', v.reading < 0);
    fan.classList.toggle('moving', !!sig.COMP);
    compLamp.classList.toggle('on', !!sig.COMP);
    runLamp.classList.toggle('on', !!sig.COMP);
    faultLamp.classList.toggle('on', !!sig.FAULT);
    wireA.classList.toggle('cut', v.broken);
    wireB.classList.toggle('cut', v.broken);
    spark.classList.toggle('on', v.broken);
    steam.classList.toggle('on', v.p > 9.3);
    puffs.classList.toggle('on', v.p >= 4);
    puffs.classList.toggle('heavy', v.use > 0.6);
  }

  const fail = makeFail(root, {
    lowAir: ['pfff…', 280, 126],
    overPressure: ['PSSHH!', GX + 14, TTOP - 30],
    shortCycle: ['HOT!', 45, 96],
    noFault: ['?!', PANEL_X + 33, 98],
    blindRun: ['?!', PANEL_X + 33, 98],
    falseFault: ['?!', PANEL_X + 33, 98],
  });

  return { root, render, fail };
}
