import { useEffect, useRef } from 'preact/hooks';
import { Award, Link2, Skull, Unlock } from 'lucide-preact';
import { confirmAsk, screen, toasts, save, updateSave, toast } from '../state';
import { dict, t } from '../i18n';
import { decode, decodeChallenge } from '../share';
import { LEVELS, levelIndex } from '../sim/levels';
import { openLevel, takeChallenge } from '../runner';
import { Game } from './Game';
import { Levels, Manual, Menu, Repair, Sandbox, Settings } from './Screens';

export function App() {
  useEffect(() => {
    // a shared ladder in the link: ask before replacing anything
    if (document.documentElement.classList.contains('capture')) return;
    const shared = decode(location.hash);
    const ch = decodeChallenge(location.hash);
    history.replaceState(null, '', location.pathname + location.search);
    if (ch) {
      const d = dict.peek().levels[ch.level];
      const lv = LEVELS[levelIndex(ch.level)];
      const goal = (d.goals as Record<string, { title: string }>)[lv.goals[ch.goal].id].title;
      confirmAsk.value = {
        text: t('ui.challengeAsk', { goal, level: d.name, n: ch.n }),
        yes: t('ui.challengeYes'),
        onYes: () => takeChallenge(ch),
      };
      return;
    }
    if (!shared) return;
    const name = dict.peek().levels[shared.level].name;
    if (levelIndex(shared.level) > save.peek().unlockedLevel) {
      toast({ title: t('ui.locked'), text: name, icon: 'link' });
      return;
    }
    confirmAsk.value = {
      text: t('ui.sharedLoad', { level: name }),
      yes: t('ui.load'),
      onYes: () => {
        updateSave((s) => { s.levels[shared.level].program = shared.program; });
        openLevel(shared.level);
      },
    };
  }, []);

  const s = screen.value;
  return (
    <div id="app" data-screen={s}>
      {s === 'menu' && <Menu />}
      {s === 'levels' && <Levels />}
      {s === 'manual' && <Manual />}
      {s === 'settings' && <Settings />}
      {s === 'sandbox' && <Sandbox />}
      {s === 'repair' && <Repair />}
      {s === 'game' && <Game />}
      <Toasts />
      <ConfirmDialog />
    </div>
  );
}

const ICONS = { trophy: Award, unlock: Unlock, skull: Skull, link: Link2 };

function Toasts() {
  return (
    <div class="toasts" aria-live="polite">
      {toasts.value.slice(0, 1).map((x) => {
        const I = ICONS[x.icon];
        return (
          <div key={x.id} class={`toast ${x.icon}`}>
            <I size={20} />
            <div><strong>{x.title}</strong><span>{x.text}</span></div>
          </div>
        );
      })}
    </div>
  );
}

function ConfirmDialog() {
  const c = confirmAsk.value;
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => { yes.current?.focus(); }, [c]);
  if (!c) return null;
  const close = () => { confirmAsk.value = null; };
  return (
    <div class="confirm-wrap">
      <div class="sheet-scrim" onClick={close} />
      <div class="confirm" role="alertdialog" aria-modal="true">
        <p>{c.text}</p>
        <div class="result-actions">
          <button class="btn" onClick={close}>{t('ui.cancel')}</button>
          <button class={`btn ${c.danger ? 'danger' : 'primary'}`} ref={yes} onClick={() => { close(); c.onYes(); }}>{c.yes}</button>
        </div>
      </div>
    </div>
  );
}
