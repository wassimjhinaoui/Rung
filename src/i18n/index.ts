// Tiny i18n: a language signal and t('dotted.path', { params }).
import { computed, signal } from '@preact/signals';
import { en, type Dict } from './en';
import { fr } from './fr';
import type { LevelId, SignalGroup } from '../sim/levels';

export type Lang = 'en' | 'fr';
export const DICTS: Record<Lang, Dict> = { en, fr };

const initial = (): Lang => {
  const saved = localStorage.getItem('rung.lang');
  if (saved === 'en' || saved === 'fr') return saved;
  return navigator.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en';
};

export const lang = signal<Lang>(initial());
export const dict = computed(() => DICTS[lang.value]);

export function setLang(l: Lang) {
  lang.value = l;
  localStorage.setItem('rung.lang', l);
  document.documentElement.lang = l;
}
document.documentElement.lang = lang.value;

function lookup(d: unknown, path: string): unknown {
  return path.split('.').reduce<any>((o, k) => (o == null ? o : o[k]), d);
}

/** Translate a dotted path, filling {name} params. Falls back to English, then the path. */
export function t(path: string, params?: Record<string, string | number>): string {
  let s = lookup(dict.value, path) ?? lookup(en, path);
  if (typeof s !== 'string') return path;
  if (params) {
    // plurals: {n|contact|contacts} picks a word by the number (French counts 0 and 1 as singular)
    s = (s as string).replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, (_, k, one, many) => {
      const v = Number(params[k]);
      return v === 1 || (v === 0 && dict.value === fr) ? one : many;
    });
    for (const [k, v] of Object.entries(params)) s = (s as string).replaceAll(`{${k}}`, String(v));
  }
  return s as string;
}

export interface SigText { name: string; short: string; on: string; off: string }

/** Names and descriptions for a signal in a level */
export function sigText(level: LevelId, id: string, group: SignalGroup): SigText {
  const d = dict.value;
  if (group === 'relay') return d.generic.relay(id);
  if (group === 'timer') return d.generic.timer(id);
  if (group === 'counter') return d.generic.counter(id);
  return (d.levels[level].signals as Record<string, SigText>)[id];
}
