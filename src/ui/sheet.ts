// Bottom sheet to pick a contact: thumb-reachable, one tap to place.
import { INPUTS, OUTPUTS, type Contact, type SignalId } from '../sim/ladder';
import { SIGNALS } from '../sim/levels';

export interface SheetResult {
  contact?: Contact;
  remove?: boolean;
}

let open: HTMLElement | null = null;

export function closeSheet() {
  if (!open) return;
  const s = open;
  open = null;
  s.classList.remove('shown');
  setTimeout(() => s.remove(), 200);
}

export function openSheet(title: string, current: Contact | null, done: (r: SheetResult) => void) {
  closeSheet();
  let nc = current?.nc ?? false;

  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `
    <div class="sheet-scrim"></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${title}">
      <div class="sheet-head">
        <h2>${title}</h2>
        <button class="sheet-close" aria-label="Close">✕</button>
      </div>
      <div class="kind" role="radiogroup" aria-label="Contact type">
        <button role="radio" data-nc="0">
          <svg viewBox="0 0 40 28" aria-hidden="true"><path d="M0 14H14M26 14H40M14 4V24M26 4V24"/></svg>
          Normally open
        </button>
        <button role="radio" data-nc="1">
          <svg viewBox="0 0 40 28" aria-hidden="true"><path d="M0 14H14M26 14H40M14 4V24M26 4V24M11 24L29 4"/></svg>
          Normally closed
        </button>
      </div>
      <p class="kind-help"></p>
      <div class="sigs"></div>
      ${current ? '<button class="remove">Remove contact</button>' : ''}
    </div>`;
  document.body.appendChild(wrap);
  open = wrap;

  const sigs = wrap.querySelector('.sigs') as HTMLElement;
  const help = wrap.querySelector('.kind-help') as HTMLElement;
  const groups: [string, SignalId[]][] = [['Sensors', INPUTS], ['Motor', OUTPUTS]];

  function draw() {
    wrap.querySelectorAll<HTMLButtonElement>('.kind button').forEach((b) => {
      const on = (b.dataset.nc === '1') === nc;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    });
    help.textContent = nc
      ? 'Lets power through while the signal is off.'
      : 'Lets power through while the signal is on.';
    sigs.replaceChildren();
    for (const [label, ids] of groups) {
      const g = document.createElement('div');
      g.className = 'sig-group';
      g.innerHTML = `<h3>${label}</h3>`;
      for (const id of ids) {
        const b = document.createElement('button');
        b.className = 'sig';
        if (current && current.sig === id && current.nc === nc) b.classList.add('current');
        b.innerHTML = `<strong>${SIGNALS[id].name}</strong><span>passes when ${nc ? SIGNALS[id].off : SIGNALS[id].on}</span>`;
        b.onclick = () => {
          closeSheet();
          done({ contact: { sig: id, nc } });
        };
        g.appendChild(b);
      }
      sigs.appendChild(g);
    }
  }

  wrap.querySelectorAll<HTMLButtonElement>('.kind button').forEach((b) => {
    b.onclick = () => {
      nc = b.dataset.nc === '1';
      draw();
    };
  });
  (wrap.querySelector('.sheet-scrim') as HTMLElement).onclick = closeSheet;
  (wrap.querySelector('.sheet-close') as HTMLElement).onclick = closeSheet;
  const rm = wrap.querySelector('.remove') as HTMLButtonElement | null;
  if (rm) rm.onclick = () => { closeSheet(); done({ remove: true }); };
  wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

  draw();
  requestAnimationFrame(() => {
    wrap.classList.add('shown');
    (wrap.querySelector('.sig') as HTMLElement)?.focus({ preventScroll: true });
  });
}
