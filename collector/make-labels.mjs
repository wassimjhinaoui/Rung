// Writes labels.json: level names, goal titles (in play order) and failure
// headlines, taken from the game's English text, so the dashboard shows
// "Garage door, Hold to open" instead of "garage 0". Run after changing levels:
//   node collector/make-labels.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { en } from '../src/i18n/en.ts';

const src = readFileSync(new URL('../src/sim/levels.ts', import.meta.url), 'utf8');
const out = {};
// each level block: id: 'garage', ... goals: [ { id: 'hold' ... }, ... ]
for (const m of src.matchAll(/id: '(\w+)',[\s\S]*?goals: \[([\s\S]*?)\n\s*\]/g)) {
  const [, level, goalsSrc] = m;
  const text = en.levels[level];
  if (!text) continue;
  const goals = [...goalsSrc.matchAll(/\{ id: '(\w+)'/g)].map(([, g]) => text.goals[g]?.title ?? g);
  const fails = Object.fromEntries(Object.entries(text.fails).map(([k, v]) => [k, v.headline]));
  out[level] = { name: text.name, goals, fails };
}
writeFileSync(new URL('./labels.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.goals.length} goals`).join(', '));
