// The garage, side cut-away, drawn in SVG. It only renders frames; the
// simulator decides what happens.
import { CAR_LEN, CAR_ROOF, type Fail, type Frame } from '../sim/garage';

const NS = 'http://www.w3.org/2000/svg';
const DOOR_X = 236; // door plane
const FLOOR = 206;
const H = 118; // opening height
const TOP = FLOOR - H;
const U = H; // one scene unit = opening height

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.appendChild(e);
  return e;
}

const SVG = `
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#22304f"/>
    <stop offset="0.7" stop-color="#7c5a78"/>
    <stop offset="1" stop-color="#e7956a"/>
  </linearGradient>
  <pattern id="slats" width="10" height="10" patternUnits="userSpaceOnUse">
    <rect width="10" height="10" fill="#3d76a8"/>
    <rect y="8.5" width="10" height="1.5" fill="#2a5680"/>
  </pattern>
  <pattern id="clad" width="16" height="9" patternUnits="userSpaceOnUse">
    <rect width="16" height="9" fill="#e6dcc8"/>
    <rect y="8" width="16" height="1" fill="#cfc2a8"/>
  </pattern>
</defs>
<rect width="400" height="240" fill="url(#sky)"/>
<circle cx="150" cy="150" r="26" fill="#f6c27a" opacity=".55"/>
<path d="M0 182 L40 170 L90 178 L140 166 L190 176 L236 170 V206 H0Z" fill="#4b4560" opacity=".55"/>
<rect y="${FLOOR}" width="400" height="34" fill="#4d4f4a"/>
<rect y="${FLOOR}" width="400" height="3" fill="#6b6e66"/>
<g id="house">
  <path d="M${DOOR_X - 8} ${TOP - 30} L${DOOR_X + 60} ${TOP - 62} L410 ${TOP - 62} L410 ${TOP - 30}Z" fill="#5a3f36"/>
  <rect x="${DOOR_X - 4}" y="${TOP - 30}" width="180" height="${H + 30}" fill="#2b2a33"/>
  <rect x="${DOOR_X + 4}" y="${TOP}" width="170" height="${H}" fill="#38363f"/>
  <rect x="${DOOR_X + 20}" y="${TOP + 22}" width="44" height="30" fill="#4a4752"/>
  <rect x="${DOOR_X - 4}" y="${TOP - 30}" width="12" height="30" fill="url(#clad)"/>
  <rect x="${DOOR_X - 10}" y="${TOP - 34}" width="174" height="6" fill="#43302a"/>
</g>
`;

export interface Scene {
  root: SVGSVGElement;
  render(f: Frame): void;
  fail(kind: Fail | null): void;
}

export function createScene(host: HTMLElement): Scene {
  const root = el('svg', { viewBox: '84 34 316 196', class: 'scene', role: 'img', 'aria-label': 'Garage door' });
  root.innerHTML = SVG;
  host.appendChild(root);

  // Car (drawn pointing right, front bumper at x = 0)
  const car = el('g', { class: 'car' }, root);
  const L = CAR_LEN * U;
  const roofY = FLOOR - CAR_ROOF * U;
  const carBody = el('g', { class: 'car-body' }, car);
  carBody.innerHTML = `
    <path d="M${-L + 4} ${FLOOR - 14} Q${-L} ${FLOOR - 34} ${-L + 16} ${FLOOR - 38} L${-L + 40} ${FLOOR - 40}
      L${-L + 58} ${roofY} L${-40} ${roofY} L${-18} ${FLOOR - 40} L-6 ${FLOOR - 36} Q2 ${FLOOR - 30} 0 ${FLOOR - 14}Z" fill="#d6463c"/>
    <path d="M${-L + 62} ${roofY + 5} L${-L + 48} ${FLOOR - 40} L${-L / 2 - 4} ${FLOOR - 40} L${-L / 2 - 4} ${roofY + 5}Z" fill="#a9d3e6" opacity=".9"/>
    <path d="M${-L / 2 + 2} ${roofY + 5} L${-L / 2 + 2} ${FLOOR - 40} L-24 ${FLOOR - 40} L-44 ${roofY + 5}Z" fill="#a9d3e6" opacity=".9"/>
    <rect x="-8" y="${FLOOR - 32}" width="6" height="5" rx="2" fill="#ffe7a0"/>
    <rect x="${-L + 2}" y="${FLOOR - 30}" width="5" height="5" rx="2" fill="#ff6b5a" class="taillight"/>
    <circle cx="${-L + 30}" cy="${FLOOR - 12}" r="12" fill="#222"/><circle cx="${-L + 30}" cy="${FLOOR - 12}" r="5" fill="#999"/>
    <circle cx="-30" cy="${FLOOR - 12}" r="12" fill="#222"/><circle cx="-30" cy="${FLOOR - 12}" r="5" fill="#999"/>`;

  // Door + roller box + motor
  const door = el('rect', { x: DOOR_X - 6, y: TOP, width: 12, height: H, fill: 'url(#slats)', class: 'door' }, root);
  const doorEdge = el('rect', { x: DOOR_X - 7, y: FLOOR - 4, width: 14, height: 4, fill: '#1f3b57' }, root);
  const motor = el('g', { class: 'motor', transform: `translate(${DOOR_X} ${TOP - 14})` }, root);
  el('rect', { x: -16, y: -12, width: 32, height: 24, rx: 4, fill: '#30343a' }, motor);
  const drum = el('g', { class: 'drum' }, motor);
  el('circle', { r: 8, fill: '#556', stroke: '#9aa', 'stroke-width': 1.5 }, drum);
  el('path', { d: 'M0 -8 V8 M-8 0 H8', stroke: '#9aa', 'stroke-width': 1.5 }, drum);
  const upLamp = el('path', { d: 'M22 -2 l6 -8 l6 8z', class: 'lamp' }, motor);
  const downLamp = el('path', { d: 'M22 2 l6 8 l6 -8z', class: 'lamp' }, motor);
  const smoke = el('g', { class: 'smoke' }, motor);
  for (let i = 0; i < 4; i++) el('circle', { cx: -6 + i * 5, cy: -14, r: 6, style: `--i:${i}` }, smoke);

  // Sensors
  const topLamp = el('circle', { cx: DOOR_X + 14, cy: TOP + 6, r: 4, class: 'lamp' }, root);
  const botLamp = el('circle', { cx: DOOR_X + 14, cy: FLOOR - 6, r: 4, class: 'lamp' }, root);
  el('rect', { x: DOOR_X + 8, y: FLOOR - 26, width: 8, height: 10, rx: 2, fill: '#222' }, root);
  const eye = el('circle', { cx: DOOR_X + 12, cy: FLOOR - 21, r: 2.6, class: 'eye' }, root);

  // Remote, held up in the air at the left
  const remote = el('g', { class: 'remote', transform: 'translate(112 64)' }, root);
  el('rect', { x: -11, y: -16, width: 22, height: 34, rx: 6, fill: '#1d1f24' }, remote);
  const remoteBtn = el('circle', { cy: -2, r: 6, class: 'remote-btn' }, remote);
  el('circle', { cy: -2, r: 6, class: 'ring' }, remote);

  const bubble = el('g', { class: 'bubble' }, root);
  const bubbleText = el('text', { 'text-anchor': 'middle' }, bubble);

  const labels = el('g', { class: 'labels' }, root);
  labels.innerHTML = `
    <text x="${DOOR_X + 22}" y="${TOP + 9}">top</text>
    <text x="${DOOR_X + 22}" y="${FLOOR - 3}">bottom</text>`;

  function render(f: Frame) {
    const h = (1 - f.pos) * H;
    door.setAttribute('height', String(Math.max(0, h)));
    doorEdge.setAttribute('y', String(TOP + h - 4));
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
    both: ['FZZZT', DOOR_X - 40, TOP - 40],
    overTop: ['SNAP!', DOOR_X - 46, TOP - 34],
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
