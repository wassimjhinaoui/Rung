// Rung play-stats collector. One file, no dependencies: Node's built-in HTTP
// server and SQLite. It accepts small anonymous event batches from the game,
// checks them hard, stores them, and serves a password-protected summary.
//
//   POST /e        event batch (text/plain JSON), from the game
//   GET  /health   "ok"
//   GET  /dash     summary page   (basic auth: rung / $DASH_PASSWORD)
//   GET  /summary  same, as JSON  (basic auth)
//
// It never stores IP addresses; they are only held in memory for rate limiting.
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import { dashHtml } from './dash.mjs';

const PORT = Number(process.env.PORT ?? 8080);
const DATA = process.env.DATA_DIR ?? './data';
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const DASH_PASSWORD = process.env.DASH_PASSWORD ?? '';
const MAX_BODY = 32 * 1024;
const MAX_EVENTS = 50;
const PER_MINUTE = 60; // batches per IP per minute

mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(`${DATA}/stats.db`);
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    received INTEGER NOT NULL,
    anon TEXT NOT NULL, sid TEXT NOT NULL,
    lang TEXT, vw TEXT, touch INTEGER,
    e TEXT NOT NULL, t INTEGER NOT NULL,
    props TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS events_e ON events (e);
  CREATE INDEX IF NOT EXISTS events_anon ON events (anon);
`);
// added later: approximate location, from the device's time zone (never from the IP)
const cols = db.prepare('PRAGMA table_info(events)').all().map((c) => c.name);
if (!cols.includes('country')) db.exec('ALTER TABLE events ADD COLUMN country TEXT; ALTER TABLE events ADD COLUMN tz TEXT;');
const ZONES = JSON.parse(readFileSync(new URL('./zones.json', import.meta.url), 'utf8'));
const insert = db.prepare('INSERT INTO events (received, anon, sid, lang, vw, touch, e, t, props, country, tz) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');

// ---------- validation: only what the game sends, nothing else ----------
const EVENTS = {
  session: { days: 'n', level: 'n', stars: 'n', standalone: 'b' },
  screen: { name: 's' },
  goal: { level: 's', goal: 'n' },
  run: { level: 's', goal: 'n', contacts: 'n', pass: 'b', fail: 's?', test: 'n', stars: 'n', secs: 'n', tries: 'n' },
  drive: { level: 's', goal: 'n' },
  hint: { level: 's', goal: 'n', fail: 's' },
  share: { level: 's' },
  coach: { done: 'b', skipped: 'n', step: 'n' },
  code: { level: 's' },
  intro: { level: 's', goal: 'n' },
  sandbox: { level: 's' },
  job: { job: 's' },
  jobDone: { job: 's', n: 'n' },
  challenge: { level: 's', goal: 'n', n: 'n' },
  challengeOpen: { level: 's', goal: 'n', n: 'n' },
  challengeWon: { level: 's', goal: 'n', n: 'n', friend: 'n' },
};
const ok = (v, type) =>
  type === 'n' ? Number.isFinite(v) && Math.abs(v) < 1e7
  : type === 'b' ? typeof v === 'boolean'
  : type === 's' ? typeof v === 'string' && v.length <= 40 && /^[\w.-]*$/.test(v)
  : type === 's?' ? v === null || ok(v, 's')
  : false;
const id = (v, max) => typeof v === 'string' && v.length >= 4 && v.length <= max && /^[\w-]+$/.test(v);

function clean(batch) {
  if (!batch || batch.v !== 1 || !id(batch.anon, 64) || !id(batch.sid, 16)) return null;
  if (!Array.isArray(batch.events) || batch.events.length > MAX_EVENTS) return null;
  const meta = {
    lang: ['en', 'fr'].includes(batch.lang) ? batch.lang : null,
    vw: ['phone', 'tablet', 'desktop'].includes(batch.vw) ? batch.vw : null,
    touch: batch.touch === true ? 1 : 0,
    tz: typeof batch.tz === 'string' && batch.tz.length <= 40 && /^[A-Za-z0-9_+\/-]+$/.test(batch.tz) ? batch.tz : null,
  };
  const now = Date.now();
  const events = [];
  for (const ev of batch.events) {
    const spec = EVENTS[ev?.e];
    if (!spec || !Number.isFinite(ev.t) || Math.abs(ev.t - now) > 7 * 86_400_000) continue;
    const props = {};
    for (const [k, type] of Object.entries(spec)) if (k in ev && ok(ev[k], type)) props[k] = ev[k];
    events.push({ e: ev.e, t: ev.t, props });
  }
  return { meta, events, anon: batch.anon, sid: batch.sid };
}

// ---------- rate limit, in memory only ----------
const hits = new Map();
setInterval(() => hits.clear(), 60_000).unref();
function limited(ip) {
  const n = (hits.get(ip) ?? 0) + 1;
  hits.set(ip, n);
  return n > PER_MINUTE;
}

// ---------- summary ----------
const LABELS = JSON.parse(readFileSync(new URL('./labels.json', import.meta.url), 'utf8'));
const LEVEL_ORDER = Object.keys(LABELS);
const rank = (lv, g) => (LEVEL_ORDER.indexOf(lv) + 1) * 100 + g; // later goals rank higher
const IDLE_CAP = 120_000; // a gap longer than 2 min between events counts as 2 min: the tab was left open
const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Everything per player, built from the raw events in time order. Fine for thousands of players. */
function perPlayer() {
  const rows = db.prepare(`SELECT anon, sid, e, t, received, props, country, vw, lang FROM events ORDER BY anon, t`).all();
  const players = new Map();
  for (const r of rows) {
    let p = players.get(r.anon);
    if (!p) {
      p = { anon: r.anon, first: r.received, last: r.received, sids: new Set(), active: 0, lastT: null, lastSid: null,
        country: null, vw: null, lang: null, runs: 0, passes: 0, fails: 0, hints: 0, drives: 0, manual: 0, shares: 0, codes: 0, intros: 0, sandboxes: 0, jobs: 0, challenges: 0, challenged: 0,
        guide: null, guideStep: -1, reached: null, passed: new Set(), cur: null, events: [] };
      players.set(r.anon, p);
    }
    const props = JSON.parse(r.props);
    p.first = Math.min(p.first, r.received);
    p.last = Math.max(p.last, r.received);
    p.sids.add(r.sid);
    if (p.lastSid === r.sid && p.lastT != null) p.active += Math.min(IDLE_CAP, Math.max(0, r.t - p.lastT));
    p.lastSid = r.sid; p.lastT = r.t;
    p.country = r.country ?? p.country; p.vw = r.vw ?? p.vw; p.lang = r.lang ?? p.lang;
    const key = props.level != null && props.goal != null ? `${props.level}:${props.goal}` : null;
    if (key && LEVEL_ORDER.includes(props.level) && (!p.reached || rank(props.level, props.goal) > rank(...p.reached))) p.reached = [props.level, props.goal];
    if (r.e === 'run') { p.runs++; if (props.pass) { p.passes++; p.passed.add(key); } else p.fails++; }
    if (r.e === 'hint') p.hints++;
    if (r.e === 'drive') p.drives++;
    if (r.e === 'share') p.shares++;
    if (r.e === 'code') p.codes++;
    if (r.e === 'intro') p.intros++;
    if (r.e === 'sandbox') p.sandboxes++;
    if (r.e === 'job') p.jobs++;
    if (r.e === 'challenge') p.challenges++;
    if (r.e === 'challengeOpen') p.challenged++;
    if (r.e === 'screen' && props.name === 'manual') p.manual++;
    if (r.e === 'coach') {
      if (props.done) p.guide = 'finished';
      else if (props.skipped != null) p.guide = 'skipped';
      if (props.step != null) p.guideStep = Math.max(p.guideStep, props.step);
      if (props.done) p.guideStep = 3;
    }
    p.events.push({ e: r.e, t: r.t, received: r.received, props, sid: r.sid });
  }
  // number players by when they first showed up: "Player 1" is the earliest
  const list = [...players.values()].sort((a, b) => a.first - b.first);
  list.forEach((p, i) => { p.no = i + 1; });
  return list;
}

/** per goal: reached, passed, where players stopped, and median effort to pass (active time, not wall time) */
function goalStats(list) {
  const goals = new Map();
  const g = (lv, n) => {
    const k = `${lv}:${n}`;
    if (!goals.has(k)) goals.set(k, { level: lv, goal: n, reached: new Set(), passed: new Set(), stuck: 0, left: 0, tries: [], secs: [], hinted: new Set() });
    return goals.get(k);
  };
  for (const p of list) {
    let on = null, since = null, tries = 0, lastT = null, lastSid = null, active = 0;
    const done = new Set();
    for (const ev of p.events) {
      if (lastSid === ev.sid && lastT != null && on) active += Math.min(IDLE_CAP, Math.max(0, ev.t - lastT));
      lastT = ev.t; lastSid = ev.sid;
      const { level, goal } = ev.props;
      if (level == null || goal == null || !LEVEL_ORDER.includes(level)) continue;
      const k = `${level}:${goal}`;
      const st = g(level, goal);
      st.reached.add(p.anon);
      if (ev.e === 'goal' && on !== k) { on = k; since = ev.t; tries = 0; active = 0; }
      if (ev.e === 'hint') st.hinted.add(p.anon);
      if (ev.e === 'run') {
        if (on !== k) { on = k; tries = 0; active = 0; }
        tries++;
        if (ev.props.pass && !done.has(k)) { done.add(k); st.passed.add(p.anon); st.tries.push(tries); st.secs.push(active / 1000); }
      }
    }
    if (p.reached) g(...p.reached)[p.passed.has(p.reached.join(':')) ? 'left' : 'stuck']++;
  }
  return [...goals.values()].sort((a, b) => rank(a.level, a.goal) - rank(b.level, b.goal)).map((s) => ({
    level: s.level, goal: s.goal, reached: s.reached.size, passed: s.passed.size, stuck: s.stuck, left: s.left,
    tries: median(s.tries), secs: median(s.secs), hinted: s.hinted.size,
  }));
}

function summary() {
  const q = (sql, ...a) => db.prepare(sql).all(...a);
  const day = 86_400_000;
  const list = perPlayer();
  const now = Date.now();
  const lastGoal = `${LEVEL_ORDER.at(-1)}:${LABELS[LEVEL_ORDER.at(-1)].goals.length - 1}`;
  const players = list.map((p) => ({
    no: p.no, first: p.first, last: p.last, sessions: p.sids.size, active: Math.round(p.active / 1000),
    country: p.country, vw: p.vw, lang: p.lang, runs: p.runs, passes: p.passes, fails: p.fails, hints: p.hints,
    drives: p.drives, manual: p.manual, guide: p.guide, guideStep: p.guideStep, reached: p.reached, reachedPassed: p.reached ? p.passed.has(p.reached.join(':')) : false,
    goalsPassed: p.passed.size, finished: p.passed.has(lastGoal),
  }));
  // a readable log of what people did, newest first
  const FEED = new Set(['sandbox', 'job', 'jobDone', 'session', 'run', 'hint', 'drive', 'share', 'code', 'coach', 'challenge', 'challengeOpen', 'challengeWon']);
  const feed = list.flatMap((p) => p.events.filter((ev) => FEED.has(ev.e) || (ev.e === 'screen' && ev.props.name === 'manual'))
    .map((ev) => ({ no: p.no, e: ev.e, t: ev.received, props: ev.props })))
    .sort((a, b) => b.t - a.t).slice(0, 40);
  const n = players.length;
  return {
    now,
    players: n,
    playersToday: players.filter((p) => p.last > now - day).length,
    playersWeek: players.filter((p) => p.last > now - 7 * day).length,
    tried: players.filter((p) => p.runs > 0).length,
    passedOne: players.filter((p) => p.passes > 0).length,
    finished: players.filter((p) => p.finished).length,
    returning: list.filter((p) => new Set(p.events.map((ev) => new Date(ev.received).toISOString().slice(0, 10))).size > 1).length,
    medianActive: median(players.map((p) => p.active)),
    runs: players.reduce((a, p) => a + p.runs, 0),
    features: {
      drive: players.filter((p) => p.drives).length,
      hint: players.filter((p) => p.hints).length,
      manual: players.filter((p) => p.manual).length,
      share: list.filter((p) => p.shares).length,
      code: list.filter((p) => p.codes).length,
      intro: list.filter((p) => p.intros).length,
      sandbox: list.filter((p) => p.sandboxes).length,
      repair: list.filter((p) => p.jobs).length,
      challenge: list.filter((p) => p.challenges).length,
      challenged: list.filter((p) => p.challenged).length,
      guideSeen: list.filter((p) => p.guideStep >= 0).length,
      guidePlus: list.filter((p) => p.guideStep >= 1).length,
      guidePicked: list.filter((p) => p.guideStep >= 2).length,
      guideDone: players.filter((p) => p.guide === 'finished').length,
      guideSkipped: players.filter((p) => p.guide === 'skipped').length,
    },
    devices: q(`SELECT vw k, COUNT(DISTINCT anon) n FROM events GROUP BY vw ORDER BY n DESC`),
    countries: q(`SELECT country k, COUNT(DISTINCT anon) n FROM events WHERE country IS NOT NULL GROUP BY country ORDER BY n DESC`),
    zones: q(`SELECT tz k, COUNT(DISTINCT anon) n FROM events WHERE tz IS NOT NULL GROUP BY tz ORDER BY n DESC LIMIT 8`),
    langs: q(`SELECT lang k, COUNT(DISTINCT anon) n FROM events GROUP BY lang ORDER BY n DESC`),
    daily: q(`SELECT date(received / 1000, 'unixepoch') d, COUNT(DISTINCT anon) n FROM events WHERE received > ? GROUP BY 1`, now - 30 * day),
    goals: goalStats(list),
    fails: q(`SELECT json_extract(props,'$.level') level, json_extract(props,'$.goal') goal,
                     json_extract(props,'$.fail') fail, COUNT(*) n, COUNT(DISTINCT anon) players
              FROM events WHERE e = 'run' AND NOT json_extract(props,'$.pass') AND json_extract(props,'$.fail') IS NOT NULL
              GROUP BY 1, 2, 3 ORDER BY n DESC LIMIT 12`),
    playerList: players.sort((a, b) => b.last - a.last).slice(0, 100),
    feed,
  };
}

function authorized(req) {
  if (!DASH_PASSWORD) return false;
  const want = Buffer.from('Basic ' + Buffer.from(`rung:${DASH_PASSWORD}`).toString('base64'));
  const got = Buffer.from(req.headers.authorization ?? '');
  return got.length === want.length && timingSafeEqual(got, want);
}

// ---------- server ----------
createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin && ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type' }).end(); return; }
  if (req.method === 'GET' && url.pathname === '/health') { res.end('ok'); return; }
  if (req.method === 'GET' && (url.pathname === '/dash' || url.pathname === '/summary')) {
    if (!authorized(req)) { res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Rung stats"' }).end(); return; }
    const s = summary();
    if (url.pathname === '/summary') res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(s, null, 2));
    else res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(dashHtml(s));
    return;
  }
  if (req.method !== 'POST' || url.pathname !== '/e') { res.writeHead(404).end(); return; }
  if (ORIGINS.length && origin && !ORIGINS.includes(origin)) { res.writeHead(403).end(); return; }
  const ip = req.headers['x-real-ip'] ?? req.socket.remoteAddress ?? '?';
  if (limited(ip)) { res.writeHead(429).end(); return; }

  let size = 0; const chunks = [];
  req.on('data', (c) => {
    size += c.length;
    if (size > MAX_BODY) { res.writeHead(413).end(); req.destroy(); return; }
    chunks.push(c);
  });
  req.on('end', () => {
    if (res.writableEnded) return;
    let batch;
    try { batch = clean(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { batch = null; }
    if (!batch) { res.writeHead(400).end(); return; }
    const now = Date.now();
    db.exec('BEGIN');
    for (const ev of batch.events) insert.run(now, batch.anon, batch.sid, batch.meta.lang, batch.meta.vw, batch.meta.touch, ev.e, ev.t, JSON.stringify(ev.props), ZONES[batch.meta.tz] ?? null, batch.meta.tz);
    db.exec('COMMIT');
    res.writeHead(204).end();
  });
}).listen(PORT, () => console.log(`rung-stats on :${PORT}`));
