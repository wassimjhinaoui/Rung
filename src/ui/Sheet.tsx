// Bottom sheets to pick a contact or set up a coil: thumb-reachable, one tap to place.
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ArrowDown, ArrowUp, Check, Copy, Minus, Plus, X } from 'lucide-preact';
import type { Coil, CoilKind, Contact, ContactKind, SignalId } from '../sim/ladder';
import { coilKindsFor, contactKindsFor, signalsFor, type BlockId, type SignalGroup } from '../sim/levels';
import { level, sandbox } from '../state';
import { dict, sigText, t } from '../i18n';
import { BlockDemo } from './Demo';
import { CoachSheetNote, coachStep } from './Coach';

interface Req<T> { title: string; current: T | null; onPick(v: T): void; onRemove?(): void; onMove?: { up?(): void; down?(): void } }
type SheetReq = ({ type: 'contact' } & Req<Contact>) | ({ type: 'coil' } & Req<Coil>) | { type: 'code'; title: string; code: string } | { type: 'blocks'; title: string; blocks: BlockId[] };

export const sheetRequest = signal<SheetReq | null>(null);
let seq = 0;

export function openSheet(req: Req<Contact>) { seq++; sheetRequest.value = { type: 'contact', ...req }; }
export function openCoilSheet(req: Req<Coil>) { seq++; sheetRequest.value = { type: 'coil', ...req }; }
export function openBlocksSheet(title: string, blocks: BlockId[]) { seq++; sheetRequest.value = { type: 'blocks', title, blocks }; }
export function openCodeSheet(title: string, code: string) { seq++; sheetRequest.value = { type: 'code', title, code }; }
export const closeSheet = () => { sheetRequest.value = null; };

export function Sheet() {
  const req = sheetRequest.value;
  if (!req) return null;
  if (req.type === 'code') return <CodeSheet key={seq} title={req.title} code={req.code} />;
  if (req.type === 'blocks') return <BlocksSheet key={seq} title={req.title} blocks={req.blocks} />;
  return req.type === 'contact' ? <ContactSheet key={seq} req={req} /> : <CoilSheet key={seq} req={req} />;
}

/** the blocks a goal is the first to need, each with a working demo */
function BlocksSheet({ title, blocks }: { title: string; blocks: BlockId[] }) {
  return (
    <Frame title={title} removeLabel="">
      <ul class="intro-blocks">
        {blocks.map((b) => {
          const d = dict.value.blocks[b];
          return (
            <li key={b}>
              <h3>{d.name}</h3>
              <BlockDemo b={b} />
              <p>{d.body}</p>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}

/** the ladder as Structured Text, to copy into a real PLC project */
function CodeSheet({ title, code }: { title: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* not allowed */ }
  };
  return (
    <Frame title={title} removeLabel="">
      <p class="code-note">{t('ui.codeNote')}</p>
      <pre class="code" tabindex={0}><code>{code}</code></pre>
      <button class="btn primary code-copy" onClick={copy}>
        {copied ? <Check size={18} /> : <Copy size={18} />}{copied ? t('ui.copied') : t('ui.copyCode')}
      </button>
    </Frame>
  );
}

const GROUP_ORDER: SignalGroup[] = ['analog', 'input', 'output', 'relay', 'timer', 'counter'];

function Frame({ title, children, onRemove, removeLabel }: {
  title: string; children: ComponentChildren; onRemove?: () => void; removeLabel: string;
}) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeSheet(); };
    addEventListener('keydown', onKey);
    return () => { cancelAnimationFrame(id); removeEventListener('keydown', onKey); };
  }, []);
  return (
    <div class={`sheet-wrap${shown ? ' shown' : ''}`}>
      <div class="sheet-scrim" onClick={closeSheet} />
      <div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div class="sheet-head">
          <h2>{title}</h2>
          <button class="icon-btn" aria-label={t('ui.cancel')} onClick={closeSheet}><X size={20} /></button>
        </div>
        {children}
        {onRemove && (
          <button class="remove" onClick={() => { closeSheet(); onRemove(); }}>{removeLabel}</button>
        )}
      </div>
    </div>
  );
}

function KindIcon({ kind }: { kind: ContactKind | CoilKind }) {
  const d: Record<string, string> = {
    no: 'M0 14H14M26 14H40M14 4V24M26 4V24',
    nc: 'M0 14H14M26 14H40M14 4V24M26 4V24M11 24L29 4',
    rise: 'M0 14H14M26 14H40M14 4V24M26 4V24M20 20V8M17 11L20 8L23 11',
  };
  if (d[kind]) return <svg viewBox="0 0 40 28" aria-hidden="true"><path d={d[kind]} /></svg>;
  if (kind === 'gt' || kind === 'lt') {
    return (
      <svg viewBox="0 0 40 28" aria-hidden="true">
        <path d="M0 14H10M30 14H40" /><rect x="10" y="4" width="20" height="20" rx="3" />
        <text x="20" y="19" text-anchor="middle">{kind === 'gt' ? '>' : '<'}</text>
      </svg>
    );
  }
  const letter = ({ out: '', set: 'S', reset: 'R', ton: 'T', tof: 'F', ctu: 'C' } as Record<string, string>)[kind];
  const box = kind === 'ton' || kind === 'tof' || kind === 'ctu';
  return (
    <svg viewBox="0 0 40 28" aria-hidden="true">
      <path d="M0 14H8M32 14H40" />
      {box ? <rect x="8" y="4" width="24" height="20" rx="3" /> : <circle cx="20" cy="14" r="11" />}
      {letter && <text x="20" y="18.5" text-anchor="middle">{letter}</text>}
    </svg>
  );
}

function SigButton({ id, group, current, help, onPick, first }: {
  id: SignalId; group: SignalGroup; current: boolean; help: string; onPick(): void; first?: boolean;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (first) ref.current?.focus({ preventScroll: true }); }, []);
  const s = sigText(level.peek().id, id, group);
  return (
    <button ref={ref} class={`sig${current ? ' current' : ''}${coachStep.value === 1 && id === 'BTN' ? ' coach-target' : ''}`} onClick={onPick}>
      <strong>{s.name}</strong>
      <span>{help}</span>
    </button>
  );
}

function ContactSheet({ req }: { req: Req<Contact> }) {
  const lv = level.peek();
  const analog = lv.machine.analog ?? [];
  const kinds: ContactKind[] = sandbox.value ? ['no', 'nc', 'rise', ...(analog.length ? ['gt', 'lt'] as ContactKind[] : [])] : contactKindsFor(lv.id);
  const [kind, setKind] = useState<ContactKind>(req.current?.kind ?? 'no');
  const cmp = kind === 'gt' || kind === 'lt';
  const a = analog[0];
  const [limit, setLimit] = useState(req.current?.value ?? (a ? Math.round((a.min + a.max) / 2) : 0));
  const bump = (d: number) => a && setLimit(Math.max(a.min, Math.min(a.max, Math.round((limit + d * a.step) * 100) / 100)));
  const sigs = signalsFor(lv).filter((s) => (s.group === 'analog') === cmp);
  const pick = (sig: SignalId) => { closeSheet(); req.onPick(cmp ? { sig, kind, value: limit } : { sig, kind }); };
  let first = true;
  return (
    <Frame title={req.title} onRemove={req.onRemove} removeLabel={t('ui.removeContact')}>
      {kinds.length > 1 && (
        <div class="kind" role="radiogroup" aria-label={t('ui.coilType')} style={{ '--n': Math.min(kinds.length, 3) }}>
          {kinds.map((k) => (
            <button key={k} role="radio" aria-checked={kind === k} class={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
              <KindIcon kind={k} />
              {t(`contactKinds.${k}`)}
            </button>
          ))}
        </div>
      )}
      <p class="kind-help">{t(`contactHelp.${kind}`)}</p>
      {cmp && a && (
        <div class="stepper">
          <span>{t('ui.limit')}</span>
          <button class="icon-btn" aria-label="−" onClick={() => bump(-1)}><Minus size={18} /></button>
          <output>{kind === 'gt' ? '>' : '<'} {limit} {a.unit}</output>
          <button class="icon-btn" aria-label="+" onClick={() => bump(1)}><Plus size={18} /></button>
        </div>
      )}
      <CoachSheetNote />
      <div class="sigs">
        {GROUP_ORDER.map((g) => {
          const ids = sigs.filter((s) => s.group === g);
          if (!ids.length) return null;
          return (
            <div class="sig-group" key={g}>
              <h3>{t(`ui.groups.${g}`)}</h3>
              {ids.map(({ id }) => {
                const s = sigText(lv.id, id, g);
                const f = first; first = false;
                return (
                  <SigButton key={id} id={id} group={g} first={f}
                    current={!!req.current && req.current.sig === id && req.current.kind === kind}
                    help={kind === 'nc' ? s.off : s.on} onPick={() => pick(id)} />
                );
              })}
            </div>
          );
        })}
      </div>
    </Frame>
  );
}

const TARGETS: Record<CoilKind, SignalGroup[]> = {
  out: ['output', 'relay'], set: ['output', 'relay'], reset: ['output', 'relay', 'counter'], ton: ['timer'], tof: ['timer'], ctu: ['counter'],
};

function CoilSheet({ req }: { req: Req<Coil> }) {
  const lv = level.peek();
  const kinds: CoilKind[] = sandbox.value ? ['out', 'set', 'reset', 'ton', 'tof', 'ctu'] : coilKindsFor(lv.id);
  const [kind, setKind] = useState<CoilKind>(req.current?.kind ?? 'out');
  const secs = kind === 'ton' || kind === 'tof';
  const timed = secs || kind === 'ctu';
  const [preset, setPreset] = useState<Record<string, number>>({
    ton: req.current?.kind === 'ton' ? req.current.preset ?? 2 : 2,
    tof: req.current?.kind === 'tof' ? req.current.preset ?? 2 : 2,
    ctu: req.current?.kind === 'ctu' ? req.current.preset ?? 3 : 3,
  });
  const step = secs ? 0.5 : 1;
  const p = preset[kind] ?? 0;
  const bump = (d: number) => setPreset({ ...preset, [kind]: Math.max(step, Math.min(secs ? 30 : 20, p + d * step)) });
  const sigs = signalsFor(lv).filter((s) => TARGETS[kind].includes(s.group));
  const pick = (target: SignalId) => {
    closeSheet();
    req.onPick(timed ? { kind, target, preset: p } : { kind, target });
  };
  let first = true;
  return (
    <Frame title={req.title} onRemove={req.onRemove} removeLabel={t('ui.removeRung')}>
      {kinds.length > 1 && (
        <div class="kind" role="radiogroup" aria-label={t('ui.coilType')} style={{ '--n': Math.min(kinds.length, 3) }}>
          {kinds.map((k) => (
            <button key={k} role="radio" aria-checked={kind === k} class={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
              <KindIcon kind={k} />
              {t(`coils.${k}`)}
            </button>
          ))}
        </div>
      )}
      <p class="kind-help">{t(`coilHelp.${kind}`)}</p>
      {timed && (
        <div class="stepper">
          <span>{t('ui.preset')}</span>
          <button class="icon-btn" aria-label="−" onClick={() => bump(-1)}><Minus size={18} /></button>
          <output>{secs ? t('ui.seconds', { n: p }) : p}</output>
          <button class="icon-btn" aria-label="+" onClick={() => bump(1)}><Plus size={18} /></button>
        </div>
      )}
      <div class="sigs">
        {GROUP_ORDER.filter((g) => TARGETS[kind].includes(g)).map((g) => {
          const ids = sigs.filter((s) => s.group === g);
          if (!ids.length) return null;
          return (
            <div class="sig-group" key={g}>
              <h3>{t('ui.target')}: {t(`ui.groups.${g}`)}</h3>
              {ids.map(({ id }) => {
                const s = sigText(lv.id, id, g);
                const f = first; first = false;
                return (
                  <SigButton key={id} id={id} group={g} first={f}
                    current={!!req.current && req.current.target === id && req.current.kind === kind}
                    help={s.on} onPick={() => pick(id)} />
                );
              })}
            </div>
          );
        })}
      </div>
      {req.onMove && (req.onMove.up || req.onMove.down) && (
        <div class="move-rung">
          <button class="btn" disabled={!req.onMove.up} onClick={() => { closeSheet(); req.onMove!.up!(); }}><ArrowUp size={18} />{t('ui.moveUp')}</button>
          <button class="btn" disabled={!req.onMove.down} onClick={() => { closeSheet(); req.onMove!.down!(); }}><ArrowDown size={18} />{t('ui.moveDown')}</button>
        </div>
      )}
    </Frame>
  );
}
