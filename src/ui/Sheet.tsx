// Bottom sheet to pick a contact: thumb-reachable, one tap to place.
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { INPUTS, OUTPUTS, type Contact, type SignalId } from '../sim/ladder';
import { SIGNALS } from '../sim/levels';

export interface SheetRequest {
  title: string;
  current: Contact | null;
  onPick(c: Contact): void;
  onRemove?(): void;
}

export const sheetRequest = signal<SheetRequest | null>(null);
let seq = 0;

export function openSheet(req: SheetRequest) {
  seq++;
  sheetRequest.value = req;
}
export const closeSheet = () => { sheetRequest.value = null; };

export function Sheet() {
  const req = sheetRequest.value;
  return req ? <SheetBody key={seq} req={req} /> : null;
}

const GROUPS: [string, SignalId[]][] = [['Sensors', INPUTS], ['Motor', OUTPUTS]];

function SheetBody({ req }: { req: SheetRequest }) {
  const [nc, setNc] = useState(req.current?.nc ?? false);
  const [shown, setShown] = useState(false);
  const first = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    first.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeSheet(); };
    addEventListener('keydown', onKey);
    return () => { cancelAnimationFrame(id); removeEventListener('keydown', onKey); };
  }, []);

  const pick = (sig: SignalId) => { closeSheet(); req.onPick({ sig, nc }); };

  return (
    <div class={`sheet-wrap${shown ? ' shown' : ''}`}>
      <div class="sheet-scrim" onClick={closeSheet} />
      <div class="sheet" role="dialog" aria-modal="true" aria-label={req.title}>
        <div class="sheet-head">
          <h2>{req.title}</h2>
          <button class="sheet-close" aria-label="Close" onClick={closeSheet}>✕</button>
        </div>
        <div class="kind" role="radiogroup" aria-label="Contact type">
          {[false, true].map((k) => (
            <button key={String(k)} role="radio" aria-checked={nc === k} class={nc === k ? 'on' : ''} onClick={() => setNc(k)}>
              <svg viewBox="0 0 40 28" aria-hidden="true">
                <path d={`M0 14H14M26 14H40M14 4V24M26 4V24${k ? 'M11 24L29 4' : ''}`} />
              </svg>
              {k ? 'Normally closed' : 'Normally open'}
            </button>
          ))}
        </div>
        <p class="kind-help">
          {nc ? 'Lets power through while the signal is off.' : 'Lets power through while the signal is on.'}
        </p>
        <div class="sigs">
          {GROUPS.map(([label, ids], gi) => (
            <div class="sig-group" key={label}>
              <h3>{label}</h3>
              {ids.map((id, i) => {
                const cur = req.current && req.current.sig === id && req.current.nc === nc;
                return (
                  <button key={id} ref={gi === 0 && i === 0 ? first : undefined} class={`sig${cur ? ' current' : ''}`} onClick={() => pick(id)}>
                    <strong>{SIGNALS[id].name}</strong>
                    <span>passes when {nc ? SIGNALS[id].off : SIGNALS[id].on}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        {req.onRemove && (
          <button class="remove" onClick={() => { closeSheet(); req.onRemove!(); }}>Remove contact</button>
        )}
      </div>
    </div>
  );
}
