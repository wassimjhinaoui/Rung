// Anonymous play stats: which goals people reach, where they get stuck and
// how many tries it takes. No names, no emails, no cookies, no IP stored on
// our side. A random id in localStorage links one device's visits together,
// so we can tell a returning player from a new one. Players can turn it off
// in Settings; with no collector address configured nothing is ever sent.
import { effect } from '@preact/signals';
import { save, screen, updateSave } from './state';
import { lang } from './i18n';

const URL = import.meta.env.VITE_STATS_URL as string | undefined;
const ANON_KEY = 'rung.anon';
const FIRST_KEY = 'rung.firstSeen';
const VERSION = 1;

type Props = Record<string, string | number | boolean | null>;
interface Event extends Props { e: string; t: number }

let queue: Event[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
const sid = Math.random().toString(36).slice(2, 10);
let goalSince = Date.now();
let runsOnGoal = 0;

const on = () => !!URL && save.peek().settings.stats;

function anonId() {
  let id = localStorage.getItem(ANON_KEY);
  if (!id) {
    id = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(ANON_KEY, id);
  }
  return id;
}

export function track(e: string, props: Props = {}) {
  if (!on()) return;
  queue.push({ e, t: Date.now(), ...props });
  if (queue.length >= 20) flush();
  else if (!timer) timer = setTimeout(flush, 10_000);
}

export function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!queue.length || !on()) { queue = []; return; }
  const body = JSON.stringify({
    v: VERSION, anon: anonId(), sid, lang: lang.peek(),
    vw: innerWidth < 600 ? 'phone' : innerWidth < 1000 ? 'tablet' : 'desktop',
    touch: matchMedia('(pointer: coarse)').matches,
    // the device's time zone, e.g. "Africa/Tunis": the collector turns it into a country. No permission needed.
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    events: queue,
  });
  queue = [];
  // text/plain keeps it a "simple" request: no CORS preflight, works in sendBeacon
  const blob = new Blob([body], { type: 'text/plain' });
  if (!navigator.sendBeacon?.(URL!, blob)) {
    fetch(URL!, { method: 'POST', body, keepalive: true, headers: { 'content-type': 'text/plain' } }).catch(() => {});
  }
}

/** call once at startup */
export function startStats() {
  // ?nostats turns stats off in this browser for good: for the maker's own
  // devices and demos, so they do not count as players
  if (new URLSearchParams(location.search).has('nostats')) {
    updateSave((x) => { x.settings.stats = false; });
    history.replaceState(null, '', location.pathname + location.hash);
  }
  if (!URL) return;
  const s = save.peek();
  let first = Number(localStorage.getItem(FIRST_KEY));
  if (!first) { first = Date.now(); localStorage.setItem(FIRST_KEY, String(first)); }
  track('session', {
    days: Math.floor((Date.now() - first) / 86_400_000),
    level: s.unlockedLevel,
    stars: Object.values(s.levels).reduce((a, l) => a + l.stars.reduce((x, y) => x + (y || 0), 0), 0),
    standalone: matchMedia('(display-mode: standalone)').matches,
  });
  effect(() => track('screen', { name: screen.value }));
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  addEventListener('pagehide', flush);
}

/** a goal came on screen; time and tries count from here */
export function goalOpened(level: string, goal: number) {
  goalSince = Date.now();
  runsOnGoal = 0;
  track('goal', { level, goal });
}

export function ran(p: { level: string; goal: number; contacts: number; pass: boolean; fail: string | null; test: number; stars: number }) {
  runsOnGoal++;
  track('run', { ...p, secs: Math.round((Date.now() - goalSince) / 1000), tries: runsOnGoal });
}
