import '@fontsource/barlow/400.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/800.css';
import './style.css';
import { render } from 'preact';
import { App } from './ui/App';

render(<App />, document.getElementById('root')!);
