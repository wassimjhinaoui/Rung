// The stats dashboard page. Plain server-rendered HTML and inline SVG: no
// scripts, no external files, so it works behind basic auth with nothing to load.
import { readFileSync } from 'node:fs';

const LABELS = JSON.parse(readFileSync(new URL('./labels.json', import.meta.url), 'utf8'));
const DEVICES = { phone: 'Phone', tablet: 'Tablet', desktop: 'Desktop' };
const LANGS = { en: 'English', fr: 'French' };
const REGIONS = new Intl.DisplayNames(['en'], { type: 'region' });
const countryName = (cc) => { try { return REGIONS.of(cc); } catch { return cc; } };
const zoneName = (tz) => tz.split('/').pop().replace(/_/g, ' ');

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (n) => Number(n ?? 0).toLocaleString('en-US');
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const levelName = (lv) => LABELS[lv]?.name ?? lv;
const goalName = (lv, g) => LABELS[lv]?.goals[g] ?? `Goal ${g + 1}`;
const failName = (lv, f) => LABELS[lv]?.fails[f] ?? f;
function duration(s) {
  if (s == null) return '';
  if (s < 60) return `${Math.round(s)} s`;
  const m = Math.floor(s / 60), r = Math.round(s % 60);
  return r ? `${m} min ${r} s` : `${m} min`;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (iso) => { const [, m, d] = iso.split('-'); return `${MONTHS[+m - 1]} ${+d}`; };

const ICON_WARN = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 1.5 15 14H1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 6v3.6M8 11.6v.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const LOGO = '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><rect width="32" height="32" rx="7" fill="var(--logo-bg)"/><path d="M8 6v20M24 6v20" stroke="var(--logo-rail)" stroke-width="3.5"/><path d="M8 16h16" stroke="var(--bar)" stroke-width="3.5"/></svg>';

// a bar whose top corners are rounded and whose base sits flat on the axis
function barPath(x, y, w, h) {
  const r = Math.min(4, w / 2, h);
  return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`;
}
function niceMax(v) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v);
}

function dailyChart(daily) {
  const byDay = new Map(daily.map((d) => [d.d, d.n]));
  const days = [];
  for (let i = 29; i >= 0; i--) {
    const iso = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    days.push({ d: iso, n: byDay.get(iso) ?? 0 });
  }
  const W = 720, H = 180, L = 34, B = 24, T = 8;
  const plotW = W - L, plotH = H - B - T, max = niceMax(Math.max(...days.map((d) => d.n)));
  const col = plotW / days.length, bw = Math.max(4, col - 6);
  const y = (v) => T + plotH - (v / max) * plotH;
  const grid = [0, max / 2, max].map((v) => `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="${v ? 'grid' : 'axis'}"/><text x="${L - 8}" y="${y(v) + 4}" class="tick" text-anchor="end">${num(v)}</text>`).join('');
  const bars = days.map((d, i) => {
    const x = L + i * col + (col - bw) / 2;
    const h = (d.n / max) * plotH;
    return `<g class="col"><title>${shortDate(d.d)}: ${d.n} ${d.n === 1 ? 'player' : 'players'}</title>
      <rect x="${L + i * col}" y="${T}" width="${col}" height="${plotH}" class="hit"/>
      ${h > 0 ? `<path d="${barPath(x, y(d.n), bw, h)}" class="bar"/>` : ''}</g>`;
  }).join('');
  const xs = [0, 10, 20, 29].map((i) => `<text x="${L + i * col + col / 2}" y="${H - 6}" class="tick" text-anchor="middle">${i === 29 ? 'Today' : shortDate(days[i].d)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Players per day over the last 30 days">${grid}${bars}${xs}</svg>`;
}

function kpi(label, value, note) {
  return `<div class="kpi"><div class="kpi-value">${value}</div><div class="kpi-label">${label}</div>${note ? `<div class="kpi-note">${note}</div>` : ''}</div>`;
}

function ago(ms, now) {
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}
const where = (cc) => (cc ? countryName(cc) : 'Unknown');
const goalRef = (lv, g) => `${esc(levelName(lv))}, ${g + 1}. ${esc(goalName(lv, g))}`;

function goalsTable(goals) {
  if (!goals.length) return empty('No goals opened yet.');
  const max = Math.max(...goals.map((g) => g.reached));
  let lastLevel = null;
  const rows = goals.map((g) => {
    const rate = pct(g.passed, g.reached);
    const hard = g.reached >= 5 && rate < 50;
    const head = g.level !== lastLevel ? `<tr class="group"><th colspan="9" scope="rowgroup">${esc(levelName(g.level))}</th></tr>` : '';
    lastLevel = g.level;
    return `${head}<tr>
      <th scope="row"><span class="goal-n">${g.goal + 1}</span>${esc(goalName(g.level, g.goal))}${hard ? `<span class="flag">${ICON_WARN}Hard</span>` : ''}</th>
      <td class="funnel" title="${g.reached} reached, ${g.passed} passed"><div class="track" style="width:${(100 * g.reached) / max}%"><div class="fill" style="width:${rate}%"></div></div></td>
      <td class="n">${num(g.reached)}</td><td class="n">${num(g.passed)}</td>
      <td class="n">${g.stuck ? `<span class="stop">${num(g.stuck)}</span>` : '<span class="dim">0</span>'}</td>
      <td class="n">${g.left || '<span class="dim">0</span>'}</td>
      <td class="n">${g.tries ?? ''}</td><td class="n">${duration(g.secs)}</td><td class="n">${g.hinted || '<span class="dim">0</span>'}</td>
    </tr>`;
  }).join('');
  return `<div class="legend"><span><i class="sw sw-track"></i>Reached the goal</span><span><i class="sw sw-fill"></i>Passed it</span><span><i class="sw sw-stop"></i>Stuck: furthest goal, not passed</span></div>
  <div class="scroll"><table class="goals">
    <thead><tr><th scope="col">Goal</th><th scope="col" class="funnel-h"><span class="sr">Players</span></th><th scope="col" class="n">Reached</th><th scope="col" class="n">Passed</th><th scope="col" class="n">Stuck here</th><th scope="col" class="n">Left after passing</th><th scope="col" class="n">Tries to pass</th><th scope="col" class="n">Time to pass</th><th scope="col" class="n">Opened a hint</th></tr></thead>
    <tbody>${rows}</tbody></table></div>
  <p class="foot-note">Stuck and left count each player once, at the furthest goal they reached; some may still be playing. Tries and time are medians over players who passed. Time counts only active play: a gap of more than 2 minutes between actions counts as 2 minutes.</p>`;
}

function playersTable(list, now) {
  if (!list.length) return empty('No players yet.');
  const rows = list.map((p) => `<tr>
    <th scope="row">Player ${p.no}</th>
    <td>${ago(p.last, now)}</td>
    <td>${esc(where(p.country))}</td>
    <td>${esc(DEVICES[p.vw] ?? 'Unknown')}, ${esc(LANGS[p.lang] ?? '?')}</td>
    <td class="n">${duration(p.active) || '0 s'}</td>
    <td class="n">${p.sessions}</td>
    <td>${p.reached ? `${goalRef(...p.reached)} <span class="chip ${p.reachedPassed ? 'ok' : 'on'}">${p.finished ? 'finished the game' : p.reachedPassed ? 'passed' : 'not passed yet'}</span>` : '<span class="dim">Never opened a goal</span>'}</td>
    <td class="n"><span class="ok-t">${p.passes}</span> / <span class="bad-t">${p.fails}</span></td>
    <td class="n">${p.hints || '<span class="dim">0</span>'}</td>
    <td>${p.guide === 'finished' ? 'Finished' : p.guide === 'skipped' ? 'Skipped' : p.guideStep >= 0 ? `<span class="dim">Stopped at: ${['tap +', 'pick a contact', 'press Run'][Math.min(p.guideStep, 2)]}</span>` : '<span class="dim">Not seen</span>'}</td>
  </tr>`).join('');
  return `<div class="scroll"><table class="players">
    <thead><tr><th scope="col">Player</th><th scope="col">Last seen</th><th scope="col">Country</th><th scope="col">Device, language</th><th scope="col" class="n">Play time</th><th scope="col" class="n">Visits</th><th scope="col">Furthest goal</th><th scope="col" class="n">Tests passed / failed</th><th scope="col" class="n">Hints</th><th scope="col">Guide</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

function feedText(f) {
  const p = f.props;
  const at = p.level != null && p.goal != null ? goalRef(p.level, p.goal) : '';
  switch (f.e) {
    case 'session': return ['open', p.days ? `came back, day ${p.days + 1}` : 'opened the game'];
    case 'run': return p.pass
      ? ['pass', `passed ${at}${p.tries > 1 ? ` on try ${p.tries}` : ' first try'}${p.stars ? `, ${p.stars} star${p.stars > 1 ? 's' : ''}` : ''}`]
      : ['fail', `failed ${at}, test ${p.test + 1}: ${esc(failName(p.level, p.fail))}`];
    case 'hint': return ['help', `opened a hint on ${at}`];
    case 'drive': return ['help', `tried test drive on ${at}`];
    case 'share': return ['open', `shared a ladder from ${esc(levelName(p.level))}`];
    case 'challenge': return ['open', `challenged a friend on ${esc(levelName(p.level))}, goal ${p.goal + 1} (${p.n} contacts)`];
    case 'challengeOpen': return ['open', `took a friend's challenge on ${esc(levelName(p.level))}, goal ${p.goal + 1}`];
    case 'challengeWon': return ['pass', `met a friend's challenge: ${p.n} contacts vs ${p.friend}`];
    case 'sandbox': return ['open', `opened the sandbox with ${esc(levelName(p.level))}`];
    case 'job': return ['open', `opened repair job ${esc(p.job)}`];
    case 'jobDone': return ['pass', `fixed repair job ${esc(p.job)} with ${p.n} contacts`];
    case 'code': return ['help', `viewed the ladder as code in ${esc(levelName(p.level))}`];
    case 'coach': return ['help', p.done ? 'finished the guide' : p.step === 0 ? 'saw the guide' : p.step === 1 ? 'tapped + (guide step 2)' : p.step === 2 ? 'placed a contact (guide step 3)' : `skipped the guide at step ${(p.skipped ?? 0) + 1}`];
    case 'screen': return ['help', 'opened the manual'];
    default: return ['open', f.e];
  }
}

function feedList(feed, now) {
  if (!feed.length) return empty('Nothing yet.');
  return `<ol class="feed">${feed.map((f) => {
    const [kind, text] = feedText(f);
    return `<li class="${kind}"><i aria-hidden="true"></i><div><span class="who">Player ${f.no}</span> ${text}<span class="when">${ago(f.t, now)}</span></div></li>`;
  }).join('')}</ol>`;
}

function failList(fails) {
  if (!fails.length) return empty('No failed tests yet.');
  const max = fails[0].n;
  return `<ol class="bars">${fails.map((f) => `<li>
    <div class="bar-text"><span class="bar-label">${esc(failName(f.level, f.fail))}</span><span class="bar-sub">${goalRef(f.level, f.goal)}. ${f.players} ${f.players === 1 ? 'player' : 'players'}</span></div>
    <div class="hbar"><div style="width:${(100 * f.n) / max}%"></div></div><span class="bar-n">${num(f.n)}</span></li>`).join('')}</ol>`;
}

/** share of all players who did something */
function usageList(rows, total) {
  if (!total) return empty('No data yet.');
  return `<ol class="bars compact">${rows.map(([label, n]) => `<li>
    <div class="bar-text"><span class="bar-label">${label}</span></div>
    <div class="hbar"><div style="width:${pct(n, total)}%"></div></div><span class="bar-n" title="${n} of ${total} players">${num(n)}</span></li>`).join('')}</ol>`;
}

function shareList(rows, names) {
  const total = rows.reduce((a, r) => a + r.n, 0);
  if (!total) return empty('No data yet.');
  const label = typeof names === 'function' ? names : (k) => names[k];
  return `<ol class="bars compact">${rows.map((r) => `<li>
    <div class="bar-text"><span class="bar-label">${esc(label(r.k) ?? r.k ?? 'Unknown')}</span></div>
    <div class="hbar"><div style="width:${pct(r.n, total)}%"></div></div><span class="bar-n">${pct(r.n, total)}%</span></li>`).join('')}</ol>`;
}

function countryList(rows) {
  const top = rows.slice(0, 10);
  const rest = rows.slice(10).reduce((a, r) => a + r.n, 0);
  if (rest) top.push({ k: 'Other countries', n: rest });
  return shareList(top, (k) => (k.length === 2 ? countryName(k) : k));
}

const empty = (text) => `<p class="empty">${text}</p>`;

export function dashHtml(s) {
  const updated = new Date(s.now).toISOString().slice(11, 16);
  const n = s.players;
  const f = s.features;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Rung play stats</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%23e6ebef'/><path d='M6 5v22M26 5v22' stroke='%2316233a' stroke-width='3.5'/><path d='M6 16h20' stroke='%23ff6a1a' stroke-width='3.5'/></svg>">
<style>${CSS}</style></head><body>
<header class="top">
  <div class="brand">${LOGO}<div><h1>Rung play stats</h1><p>Anonymous plays of the live game</p></div></div>
  <div class="meta"><span>Updated ${updated} UTC</span><a class="btn" href="/dash">Refresh</a></div>
</header>
<main>
  <section class="kpis" aria-label="Totals">
    ${kpi('Players', num(n), `${num(s.playersToday)} today, ${num(s.playersWeek)} this week`)}
    ${kpi('Ran a test', n ? pct(s.tried, n) + '%' : '-', `${num(s.tried)} of ${num(n)}; ${num(s.passedOne)} passed one`)}
    ${kpi('Play time', s.medianActive != null ? duration(s.medianActive) : '-', 'Median per player, active time only')}
    ${kpi('Came back', n ? pct(s.returning, n) + '%' : '-', `${num(s.returning)} played on more than one day`)}
    ${kpi('Finished the game', num(s.finished), `Passed the last goal; ${num(s.runs)} tests run in total`)}
  </section>

  <section class="card">
    <div class="card-head"><h2>How far players get</h2><span class="card-note">Every goal in play order</span></div>
    ${goalsTable(s.goals)}
  </section>

  <section class="card">
    <div class="card-head"><h2>Players</h2><span class="card-note">Most recent first. Numbered by when they first played</span></div>
    ${playersTable(s.playerList, s.now)}
  </section>

  <div class="split">
    <section class="card">
      <div class="card-head"><h2>Recent activity</h2><span class="card-note">Last 40 things players did</span></div>
      ${feedList(s.feed, s.now)}
    </section>
    <div class="stack">
      <section class="card"><div class="card-head"><h2>Help used</h2><span class="card-note">Players, out of ${num(n)}, who did it at least once</span></div>
        ${usageList([['Saw the guide', f.guideSeen], ['Guide: tapped +', f.guidePlus], ['Guide: placed a contact', f.guidePicked], ['Finished the guide', f.guideDone], ['Skipped the guide', f.guideSkipped], ['Opened a hint', f.hint], ['Used test drive', f.drive], ['Opened the manual', f.manual], ['Shared a ladder', f.share], ['Opened a New for this goal tip', f.intro], ['Viewed as code', f.code], ['Opened the sandbox', f.sandbox], ['Opened the repair shop', f.repair], ['Challenged a friend', f.challenge], ['Came from a challenge', f.challenged]], n)}</section>
      <section class="card"><div class="card-head"><h2>Where players are</h2><span class="card-note">Country, from the device's time zone</span></div>
        ${countryList(s.countries)}
        ${s.zones.length ? `<p class="zones">Main time zones: ${s.zones.map((z) => `${esc(zoneName(z.k))} (${z.n})`).join(', ')}</p>` : ''}</section>
      <section class="card"><div class="card-head"><h2>Devices</h2></div>${shareList(s.devices, DEVICES)}</section>
      <section class="card"><div class="card-head"><h2>Languages</h2></div>${shareList(s.langs, LANGS)}</section>
    </div>
  </div>

  <div class="split">
    <section class="card">
      <div class="card-head"><h2>Most common failures</h2><span class="card-note">Failed tests, by what went wrong</span></div>
      ${failList(s.fails)}
    </section>
    <section class="card">
      <div class="card-head"><h2>Players per day</h2><span class="card-note">Last 30 days</span></div>
      ${dailyChart(s.daily)}
    </section>
  </div>
</main>
<footer>Each player is a random number stored on their device. Location is the country of the device's time zone; IP addresses are never stored or used. Players can turn stats off in Settings.</footer>
</body></html>`;
}

const CSS = `
:root{--bg:#e6ebef;--card:#fff;--ink:#16233a;--muted:#4e5d72;--line:#d5dce3;--grid:#e6ebef;--bar:#f26a1b;--bar-hover:#b84a0c;--track:#fbd3b8;
  --warn:#8a5300;--warn-bg:#fff3d6;--ok:#13794a;--ok-bg:#dcf3e6;--bad:#b42318;--logo-bg:#e6ebef;--logo-rail:#16233a;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--bg:#0f1726;--card:#172235;--ink:#e8edf3;--muted:#a2b0c2;--line:#2a3851;--grid:#223049;--bar:#ff7a2e;--bar-hover:#ffa66b;
  --track:#5a3420;--warn:#ffc65c;--warn-bg:#3a2c10;--ok:#5fd394;--ok-bg:#163a28;--bad:#ff8a7a;--logo-bg:#223049;--logo-rail:#e8edf3;color-scheme:dark}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
.top{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;max-width:1120px;margin:0 auto;padding:28px 24px 8px}
.brand{display:flex;align-items:center;gap:12px}
h1{margin:0;font-size:22px;line-height:1.2;letter-spacing:-.01em}
.brand p{margin:2px 0 0;color:var(--muted);font-size:14px}
.meta{display:flex;align-items:center;gap:12px;color:var(--muted);font-size:14px}
.btn{color:var(--ink);text-decoration:none;font-weight:600;padding:7px 14px;border:1.5px solid var(--line);border-radius:8px;background:var(--card)}
.btn:hover{border-color:var(--muted)}
.btn:focus-visible{outline:3px solid var(--bar);outline-offset:2px}
main{max-width:1120px;margin:0 auto;padding:16px 24px 8px;display:grid;gap:16px}
.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:16px}
.kpi,.card{background:var(--card);border:1px solid var(--line);border-radius:12px}
.kpi{padding:18px 20px}
.kpi-value{font-size:32px;font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.kpi-label{margin-top:6px;font-weight:600}
.kpi-note{color:var(--muted);font-size:13px}
.card{padding:20px}
.card-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}
h2{margin:0;font-size:17px}
.card-note{color:var(--muted);font-size:13px}
.chart{width:100%;height:auto;display:block}
.chart .grid{stroke:var(--grid);stroke-width:1}
.chart .axis{stroke:var(--line);stroke-width:1}
.chart .tick{fill:var(--muted);font-size:11px}
.chart .bar{fill:var(--bar)}
.chart .hit{fill:transparent}
.chart .col:hover .bar{fill:var(--bar-hover)}
.chart .col:hover .hit{fill:var(--grid);opacity:.5}
.legend{display:flex;gap:18px;color:var(--muted);font-size:13px;margin:-4px 0 10px}
.legend span{display:inline-flex;align-items:center;gap:6px}
.sw{display:inline-block;width:12px;height:12px;border-radius:3px}
.sw-track{background:var(--track)}.sw-fill{background:var(--bar)}.sw-stop{background:var(--warn-bg);border:1.5px solid var(--warn)}
.stop{display:inline-block;min-width:24px;padding:0 6px;border-radius:999px;background:var(--warn-bg);color:var(--warn);font-weight:700;text-align:center}
.dim{color:var(--muted);opacity:.7}
.foot-note{margin:12px 0 0;color:var(--muted);font-size:13px}
.chip{display:inline-block;margin-left:6px;padding:0 8px;border-radius:999px;font-size:12px;font-weight:600}
.chip.ok{background:var(--ok-bg);color:var(--ok)}.chip.on{background:var(--grid);color:var(--muted)}
.ok-t{color:var(--ok);font-weight:700}.bad-t{color:var(--bad);font-weight:700}
.players td,.players th{font-size:14px}
.feed{list-style:none;margin:0;padding:0;max-height:620px;overflow-y:auto}
.feed li{display:grid;grid-template-columns:14px 1fr;gap:10px;padding:9px 0;border-bottom:1px solid var(--line);font-size:14px;line-height:1.45}
.feed li:last-child{border-bottom:none}
.feed i{width:10px;height:10px;border-radius:50%;margin-top:5px;background:var(--muted)}
.feed .pass i{background:var(--ok)}.feed .fail i{background:var(--bad)}.feed .help i{background:var(--bar)}
.feed .who{font-weight:700}
.feed .when{display:block;color:var(--muted);font-size:12px}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{padding:9px 10px;text-align:left;border-bottom:1px solid var(--line);white-space:nowrap}
thead th{color:var(--muted);font-size:13px;font-weight:600}
tbody th{font-weight:500}
tr.group th{padding-top:16px;font-weight:700;border-bottom:none;font-size:14px}
.n{text-align:right}
.goal-n{display:inline-block;min-width:20px;color:var(--muted)}
.funnel{width:32%;min-width:140px}
.track{height:12px;border-radius:4px;background:var(--track);overflow:hidden;min-width:4px}
.fill{height:100%;background:var(--bar);border-radius:4px 0 0 4px}
.flag{display:inline-flex;align-items:center;gap:4px;margin-left:10px;padding:1px 8px;border-radius:999px;background:var(--warn-bg);color:var(--warn);font-size:12px;font-weight:700}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.split{display:grid;grid-template-columns:3fr 2fr;gap:16px;align-items:start}
.stack{display:grid;gap:16px}
main>*,.split>*,.stack>*{min-width:0}
.bars{list-style:none;margin:0;padding:0;display:grid;gap:14px}
.bars li{display:grid;grid-template-columns:1fr 52px;grid-template-rows:auto auto;column-gap:14px;align-items:center}
.bars .bar-text{grid-column:1/-1;display:flex;flex-direction:column}
.bars .hbar{grid-column:1/2;height:10px;background:var(--grid);border-radius:4px;overflow:hidden;margin-top:6px}
.bars .hbar div{height:100%;background:var(--bar);border-radius:0 4px 4px 0;min-width:4px}
.bars .bar-n{grid-column:2/3;grid-row:2;text-align:right;font-weight:700;font-variant-numeric:tabular-nums;margin-top:6px}
.bars.compact li{grid-template-columns:minmax(90px,max-content) 1fr 48px;grid-template-rows:auto}
.zones{margin:14px 0 0;color:var(--muted);font-size:13px}
.bars.compact .bar-text{grid-column:1}.bars.compact .hbar{grid-column:2;margin:0}.bars.compact .bar-n{grid-column:3;grid-row:1;margin:0;text-align:right}
.bar-label{font-weight:500}
.bar-sub{color:var(--muted);font-size:13px}
.empty{margin:0;padding:24px 0;color:var(--muted);text-align:center}
footer{max-width:1120px;margin:0 auto;padding:12px 24px 32px;color:var(--muted);font-size:13px}
@media (max-width:1000px){.kpis{grid-template-columns:repeat(3,1fr)}}
@media (max-width:860px){.kpis{grid-template-columns:repeat(2,1fr)}.split{grid-template-columns:1fr}}
@media (max-width:420px){.chart .tick{font-size:24px}.top,main{padding-left:14px;padding-right:14px}.kpi-value{font-size:26px}.card{padding:16px}}
`;
