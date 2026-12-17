// The garage at night, side cut-away, drawn in SVG. It only renders frames;
// the simulator decides what happens.
import { CAR_LEN, CAR_ROOF, type Fail, type Frame } from '../sim/garage';

const NS = 'http://www.w3.org/2000/svg';
const DOOR_X = 236; // door plane
const FLOOR = 206;
const H = 118; // opening height
const TOP = FLOOR - H;
const U = H; // one scene unit = opening height
const BACK = 400; // back wall of the garage

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.appendChild(e);
  return e;
}

// fixed "random" stars so every load looks the same
const STARS = [
  [96, 44, 0.9], [128, 58, 0.6], [150, 40, 1.1], [176, 66, 0.7], [204, 48, 0.8], [262, 42, 0.6],
  [300, 54, 1], [338, 40, 0.7], [372, 60, 0.9], [118, 82, 0.5], [224, 74, 0.5], [356, 78, 0.6],
];

const SVG = `
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#070d1a"/>
    <stop offset=".65" stop-color="#14213a"/>
    <stop offset="1" stop-color="#263552"/>
  </linearGradient>
  <radialGradient id="lampPool" cx=".5" cy=".5" r=".5">
    <stop offset="0" stop-color="#ffcf7a" stop-opacity=".55"/>
    <stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="cone" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffd58a" stop-opacity=".38"/>
    <stop offset="1" stop-color="#ffd58a" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="spill" x1="1" y1="0" x2="0" y2="0">
    <stop offset="0" stop-color="#ffc46b" stop-opacity=".5"/>
    <stop offset="1" stop-color="#ffc46b" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="inside" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#5a4430"/>
    <stop offset="1" stop-color="#2e241c"/>
  </linearGradient>
  <linearGradient id="roller" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#9aa6b2"/>
    <stop offset=".5" stop-color="#c3ccd4"/>
    <stop offset="1" stop-color="#7d8995"/>
  </linearGradient>
  <linearGradient id="beam" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#fff3c4" stop-opacity=".35"/>
    <stop offset="1" stop-color="#fff3c4" stop-opacity="0"/>
  </linearGradient>
  <pattern id="ribs" width="12" height="7" patternUnits="userSpaceOnUse">
    <rect width="12" height="7" fill="url(#roller)"/>
    <rect y="5.5" width="12" height="1.5" fill="#5d6874"/>
  </pattern>
  <pattern id="siding" width="20" height="8" patternUnits="userSpaceOnUse">
    <rect width="20" height="8" fill="#2a3340"/>
    <rect y="7" width="20" height="1" fill="#1f2731"/>
  </pattern>
</defs>
<rect x="0" y="0" width="420" height="240" fill="url(#sky)"/>
${STARS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#dfe8ff" opacity=".8"/>`).join('')}
<path d="M318 52 a12 12 0 1 0 10 18 a10 10 0 1 1 -10 -18z" fill="#f3e9c6"/>
<path d="M80 206 V164 h22 v-12 h26 v12 h16 V206Z M150 206 V172 h30 v-8 h24 v42Z" fill="#101827"/>
<rect x="90" y="172" width="6" height="7" fill="#ffcf7a" opacity=".8"/>
<rect x="160" y="180" width="6" height="7" fill="#ffcf7a" opacity=".6"/>
<rect x="0" y="${FLOOR}" width="420" height="40" fill="#15181d"/>
<rect x="0" y="${FLOOR}" width="420" height="2" fill="#2a2f37"/>
<ellipse cx="170" cy="${FLOOR + 4}" rx="70" ry="9" fill="url(#lampPool)"/>
<path d="M156 110 L210 ${FLOOR} L126 ${FLOOR}Z" fill="url(#cone)"/>
<g fill="#2b313a">
  <rect x="148" y="104" width="4" height="${FLOOR - 104}"/>
  <path d="M146 104 h24 l2 5 h-28z"/>
</g>
<rect x="152" y="109" width="16" height="3" rx="1.5" fill="#ffe2a8"/>
<g id="house">
  <rect x="${DOOR_X - 4}" y="${TOP - 30}" width="${BACK - DOOR_X + 20}" height="${H + 30}" fill="url(#siding)"/>
  <rect x="${DOOR_X + 4}" y="${TOP}" width="${BACK - DOOR_X}" height="${H}" fill="url(#inside)"/>
  <rect x="${DOOR_X + 40}" y="${TOP + 26}" width="52" height="6" fill="#3a2e24"/>
  <rect x="${DOOR_X + 48}" y="${TOP + 32}" width="8" height="18" fill="#6b5a46"/>
  <rect x="${DOOR_X + 62}" y="${TOP + 32}" width="12" height="12" fill="#7a3d34"/>
  <path d="M${DOOR_X + 110} ${TOP} v10" stroke="#8a7a64" stroke-width="1"/>
  <circle cx="${DOOR_X + 110}" cy="${TOP + 13}" r="4" fill="#ffe2a8" class="bulb"/>
  <path d="M${DOOR_X - 12} ${TOP - 30} L${DOOR_X + 56} ${TOP - 64} L430 ${TOP - 64} L430 ${TOP - 30}Z" fill="#1a1e25"/>
  <rect x="${DOOR_X - 14}" y="${TOP - 34}" width="${BACK - DOOR_X + 40}" height="5" fill="#0f1217"/>
</g>
`;

export interface Scene {
  root: SVGSVGElement;
  render(f: Frame): void;
  fail(kind: Fail | null): void;
}

export function createScene(host: HTMLElement): Scene {
  const root = el('svg', { viewBox: '84 34 316 196', class: 'scene', role: 'img', 'aria-label': 'Garage door at night' });
  root.innerHTML = SVG;
  host.appendChild(root);

  // warm light from inside the garage, spilling out as the door opens
  const spill = el('path', { d: `M${DOOR_X} ${TOP + 8} L${DOOR_X} ${FLOOR} L${DOOR_X - 120} ${FLOOR + 30} L${DOOR_X - 120} ${FLOOR}Z`, fill: 'url(#spill)', opacity: 0 }, root);

  // Car, pointing right into the garage, front bumper at x = 0
  const car = el('g', { class: 'car' }, root);
  const L = CAR_LEN * U;
  const roofY = FLOOR - CAR_ROOF * U;
  const carBody = el('g', { class: 'car-body' }, car);
  carBody.innerHTML = `
    <path d="M-2 ${FLOOR - 31} L90 ${FLOOR - 46} L90 ${FLOOR - 10} L-2 ${FLOOR - 26}Z" fill="url(#beam)"/>
    <path d="M${-L + 4} ${FLOOR - 14} Q${-L} ${FLOOR - 34} ${-L + 16} ${FLOOR - 38} L${-L + 40} ${FLOOR - 40}
      L${-L + 58} ${roofY} L${-40} ${roofY} L${-18} ${FLOOR - 40} L-6 ${FLOOR - 36} Q2 ${FLOOR - 30} 0 ${FLOOR - 14}Z" fill="#1f6f78"/>
    <path d="M${-L + 58} ${roofY} L${-40} ${roofY} L${-18} ${FLOOR - 40} L${-L + 40} ${FLOOR - 40}Z" fill="#185962"/>
    <path d="M${-L + 62} ${roofY + 5} L${-L + 48} ${FLOOR - 41} L${-L / 2 - 4} ${FLOOR - 41} L${-L / 2 - 4} ${roofY + 5}Z" fill="#9cc7d6" opacity=".55"/>
    <path d="M${-L / 2 + 2} ${roofY + 5} L${-L / 2 + 2} ${FLOOR - 41} L-24 ${FLOOR - 41} L-44 ${roofY + 5}Z" fill="#9cc7d6" opacity=".55"/>
    <path d="M${-L + 6} ${FLOOR - 26} H-4" stroke="#2c8590" stroke-width="1.2"/>
    <rect x="-8" y="${FLOOR - 32}" width="7" height="5" rx="2" fill="#fff3c4"/>
    <rect x="${-L + 2}" y="${FLOOR - 31}" width="5" height="6" rx="2" fill="#ff4a3d" class="taillight"/>
    <circle cx="${-L + 30}" cy="${FLOOR - 12}" r="12" fill="#0c0e11"/><circle cx="${-L + 30}" cy="${FLOOR - 12}" r="5" fill="#59636e"/>
    <circle cx="-30" cy="${FLOOR - 12}" r="12" fill="#0c0e11"/><circle cx="-30" cy="${FLOOR - 12}" r="5" fill="#59636e"/>`;

  // Door, roller drum, motor
  const door = el('rect', { x: DOOR_X - 6, y: TOP, width: 12, height: H, fill: 'url(#ribs)', class: 'door' }, root);
  const doorEdge = el('rect', { x: DOOR_X - 7, y: FLOOR - 4, width: 14, height: 4, rx: 1, fill: '#3b444e' }, root);
  const motor = el('g', { class: 'motor', transform: `translate(${DOOR_X} ${TOP - 14})` }, root);
  el('rect', { x: -17, y: -12, width: 34, height: 24, rx: 4, fill: '#20262d', stroke: '#3b444e' }, motor);
  const drum = el('g', { class: 'drum' }, motor);
  el('circle', { r: 8, fill: '#39424c', stroke: '#8a96a2', 'stroke-width': 1.5 }, drum);
  el('path', { d: 'M0 -8 V8 M-8 0 H8', stroke: '#8a96a2', 'stroke-width': 1.5 }, drum);
  const upLamp = el('path', { d: 'M22 -2 l6 -8 l6 8z', class: 'lamp' }, motor);
  const downLamp = el('path', { d: 'M22 2 l6 8 l6 -8z', class: 'lamp' }, motor);
  const smoke = el('g', { class: 'smoke' }, motor);
  for (let i = 0; i < 4; i++) el('circle', { cx: -6 + i * 5, cy: -14, r: 6, style: `--i:${i}` }, smoke);

  // Sensors
  const topLamp = el('circle', { cx: DOOR_X + 14, cy: TOP + 6, r: 3.5, class: 'lamp' }, root);
  const botLamp = el('circle', { cx: DOOR_X + 14, cy: FLOOR - 6, r: 3.5, class: 'lamp' }, root);
  el('rect', { x: DOOR_X + 8, y: FLOOR - 27, width: 9, height: 11, rx: 2, fill: '#0f1216', stroke: '#3b444e' }, root);
  const eye = el('circle', { cx: DOOR_X + 12.5, cy: FLOOR - 21.5, r: 2.6, class: 'eye' }, root);
  const labels = el('g', { class: 'labels' }, root);
  labels.innerHTML = `
    <text x="${DOOR_X + 21}" y="${TOP + 9}">top</text>
    <text x="${DOOR_X + 21}" y="${FLOOR - 3}">bottom</text>
    <text x="${DOOR_X + 21}" y="${FLOOR - 18}">car eye</text>`;

  // Remote, up in the air on the left
  const remote = el('g', { class: 'remote', transform: 'translate(112 66)' }, root);
  el('rect', { x: -11, y: -17, width: 22, height: 36, rx: 6, fill: '#171b21', stroke: '#3b444e' }, remote);
  const remoteBtn = el('circle', { cy: -3, r: 6, class: 'remote-btn' }, remote);
  el('circle', { cy: -3, r: 6, class: 'ring' }, remote);
  el('rect', { x: -5, y: 9, width: 10, height: 2, rx: 1, fill: '#3b444e' }, remote);
  el('text', { y: 30, 'text-anchor': 'middle', class: 'remote-label' }, remote).textContent = 'remote';

  const bubble = el('g', { class: 'bubble' }, root);
  const bubbleText = el('text', { 'text-anchor': 'middle' }, bubble);

  function render(f: Frame) {
    const h = (1 - f.pos) * H;
    door.setAttribute('height', String(Math.max(0, h)));
    doorEdge.setAttribute('y', String(TOP + h - 4));
    spill.setAttribute('opacity', String(f.pos.toFixed(3)));
    car.setAttribute('transform', `translate(${DOOR_X + f.carX * U} 0)`);
    upLamp.classList.toggle('on', f.sig.UP);
    downLamp.classList.toggle('on', f.sig.DOWN);
    drum.setAttribute('transform', `rotate(${(-f.pos * 900) % 360})`);
    topLamp.classList.toggle('on', f.sig.TOP);
    botLamp.classList.toggle('on', f.sig.BOT);
    eye.classList.toggle('on', f.sig.CAR);
    remoteBtn.classList.toggle('on', f.sig.BTN);
    remote.classList.toggle('pressed', f.sig.BTN);
  }

  const WORDS: Record<Fail, [string, number, number]> = {
    both: ['FZZZT', DOOR_X - 52, TOP + 6],
    overTop: ['SNAP!', DOOR_X - 46, TOP + 6],
    overBottom: ['CRUNCH', DOOR_X - 56, FLOOR - 50],
    carHit: ['BONK!', DOOR_X - 30, roofY - 22],
    noMove: ['…?', DOOR_X - 30, TOP + 40],
    stalled: ['…?', DOOR_X - 30, TOP + 40],
    wrongEnd: ['hm?', DOOR_X - 30, TOP + 40],
  };

  function fail(kind: Fail | null) {
    root.dataset.fail = kind ?? '';
    if (!kind) {
      root.classList.remove('failing');
      return;
    }
    const [word, x, y] = WORDS[kind];
    bubbleText.textContent = word;
    bubble.setAttribute('transform', `translate(${x} ${y})`);
    // restart CSS animations
    root.classList.remove('failing');
    void root.getBoundingClientRect();
    root.classList.add('failing');
  }

  return { root, render, fail };
}
