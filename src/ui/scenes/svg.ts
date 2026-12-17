// Shared bits for the machine scenes: element helper, failure bubble.
import type { Signals } from '../../sim/ladder';

export const NS = 'http://www.w3.org/2000/svg';

export function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.appendChild(e);
  return e;
}

export interface Scene {
  root: SVGSVGElement;
  render(view: any, sig: Signals): void;
  fail(code: string | null): void;
}

/** label text for a signal, from the current language */
export type Label = (id: string) => string;

export function makeRoot(host: HTMLElement, viewBox: string, aria: string, inner: string) {
  const root = el('svg', { viewBox, class: 'scene', role: 'img', 'aria-label': aria });
  root.innerHTML = inner;
  host.appendChild(root);
  return root;
}

/** A comic word that pops up where something broke. */
export function makeFail(root: SVGSVGElement, words: Record<string, [string, number, number]>) {
  const bubble = el('g', { class: 'bubble' }, root);
  const text = el('text', { 'text-anchor': 'middle' }, bubble);
  return (code: string | null) => {
    root.dataset.fail = code ?? '';
    root.classList.remove('failing');
    if (!code) return;
    const [word, x, y] = words[code] ?? ['?!', 150, 80];
    text.textContent = word;
    bubble.setAttribute('transform', `translate(${x} ${y})`);
    void root.getBoundingClientRect(); // restart CSS animations
    root.classList.add('failing');
  };
}

export const STARS = [
  [16, 14, 0.9], [44, 30, 0.6], [70, 10, 1.1], [96, 36, 0.7], [124, 18, 0.8], [182, 12, 0.6],
  [220, 26, 1], [258, 10, 0.7], [292, 30, 0.9], [36, 52, 0.5], [144, 46, 0.5], [276, 50, 0.6],
];
export const starsSvg = (dy = 0) => STARS.map(([x, y, r]) => `<circle cx="${x}" cy="${y + dy}" r="${r}" fill="#dfe8ff" opacity=".7"/>`).join('');
