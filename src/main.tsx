import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/bricolage-grotesque/600.css';
import '@fontsource/bricolage-grotesque/800.css';
import './style.css';
import { render } from 'preact';
import { App } from './ui/App';
import { startStats } from './stats';

render(<App />, document.getElementById('root')!);
startStats();
