import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/bricolage-grotesque/600.css';
import '@fontsource/bricolage-grotesque/800.css';
import './style.css';
import { render } from 'preact';
import { App } from './ui/App';
import { startStats } from './stats';

// dev only: ?capture=level.goal.test.seconds&lang=en#l=..&p=.. shows one moment
// of a run, for recording demo clips. Never part of the live build.
const cap = import.meta.env.DEV ? new URLSearchParams(location.search).get('capture') : null;
const capHash = location.hash;
if (cap) document.documentElement.classList.add('capture');

render(<App />, document.getElementById('root')!);

if (cap) {
  Promise.all([import('./runner'), import('./share'), import('./i18n')]).then(([run, share, i18n]) => {
    const q = new URLSearchParams(location.search);
    i18n.setLang(q.get('lang') === 'fr' ? 'fr' : 'en');
    const [level, goal, test, at] = cap.split('.').reduce<string[]>((a, x, k) => (k < 3 ? [...a, x] : [a[0], a[1], a[2], (a[3] ? a[3] + '.' : '') + x]), []);
    const shared = share.decode(capHash)!;
    const info = run.captureAt(level as never, Number(goal), Number(test), Number(at), shared.program);
    document.title = `frames=${info.frames} fail=${info.fail}`;
  });
} else {
  startStats();
}
