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
  coach: { done: 'b', skipped: 'n' },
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
function summary() {
  const q = (sql, ...a) => db.prepare(sql).all(...a);
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const goals = q(`
    WITH runs AS (SELECT anon, json_extract(props,'$.level') lv, json_extract(props,'$.goal') g,
                         json_extract(props,'$.pass') pass, json_extract(props,'$.tries') tries,
                         json_extract(props,'$.secs') secs
                  FROM events WHERE e = 'run'),
         firstPass AS (SELECT anon, lv, g, MIN(tries) tries, MIN(secs) secs FROM runs WHERE pass GROUP BY anon, lv, g),
         opened AS (SELECT json_extract(props,'$.level') lv, json_extract(props,'$.goal') g, COUNT(DISTINCT anon) n
                    FROM events WHERE e = 'goal' GROUP BY 1, 2),
         hints AS (SELECT json_extract(props,'$.level') lv, json_extract(props,'$.goal') g, COUNT(DISTINCT anon) n
                   FROM events WHERE e = 'hint' GROUP BY 1, 2)
    SELECT o.lv level, o.g goal, o.n opened,
           (SELECT COUNT(DISTINCT anon) FROM runs r WHERE r.lv = o.lv AND r.g = o.g) tried,
           (SELECT COUNT(*) FROM firstPass f WHERE f.lv = o.lv AND f.g = o.g) passed,
           (SELECT ROUND(AVG(tries), 1) FROM firstPass f WHERE f.lv = o.lv AND f.g = o.g) avgTries,
           (SELECT ROUND(AVG(secs)) FROM firstPass f WHERE f.lv = o.lv AND f.g = o.g) avgSecs,
           COALESCE((SELECT n FROM hints h WHERE h.lv = o.lv AND h.g = o.g), 0) hinted
    FROM opened o ORDER BY CASE o.lv WHEN 'garage' THEN 0 WHEN 'tank' THEN 1 WHEN 'crossing' THEN 2 WHEN 'packer' THEN 3 ELSE 4 END, o.g`);
  const fails = q(`SELECT json_extract(props,'$.level') level, json_extract(props,'$.goal') goal,
                          json_extract(props,'$.fail') fail, COUNT(*) n, COUNT(DISTINCT anon) players
                   FROM events WHERE e = 'run' AND NOT json_extract(props,'$.pass') AND json_extract(props,'$.fail') IS NOT NULL
                   GROUP BY 1, 2, 3 ORDER BY n DESC LIMIT 12`);
  const day = 86_400_000;
  const since = Date.now() - 30 * day;
  const daily = q(`SELECT date(received / 1000, 'unixepoch') d, COUNT(DISTINCT anon) n
                   FROM events WHERE received > ? GROUP BY 1`, since);
  return {
    players: one(`SELECT COUNT(DISTINCT anon) n FROM events`).n,
    playersToday: one(`SELECT COUNT(DISTINCT anon) n FROM events WHERE received > ?`, Date.now() - day).n,
    playersWeek: one(`SELECT COUNT(DISTINCT anon) n FROM events WHERE received > ?`, Date.now() - 7 * day).n,
    returning: one(`SELECT COUNT(*) n FROM (SELECT anon FROM events WHERE e='session' GROUP BY anon HAVING MAX(json_extract(props,'$.days')) >= 1)`).n,
    runs: one(`SELECT COUNT(*) n FROM events WHERE e = 'run'`).n,
    devices: q(`SELECT vw k, COUNT(DISTINCT anon) n FROM events GROUP BY vw ORDER BY n DESC`),
    countries: q(`SELECT country k, COUNT(DISTINCT anon) n FROM events WHERE country IS NOT NULL GROUP BY country ORDER BY n DESC`),
    zones: q(`SELECT tz k, COUNT(DISTINCT anon) n FROM events WHERE tz IS NOT NULL GROUP BY tz ORDER BY n DESC LIMIT 8`),
    langs: q(`SELECT lang k, COUNT(DISTINCT anon) n FROM events GROUP BY lang ORDER BY n DESC`),
    guide: one(`SELECT COALESCE(SUM(json_extract(props,'$.done') = 1), 0) finished, COALESCE(SUM(json_extract(props,'$.skipped') IS NOT NULL), 0) skipped FROM events WHERE e='coach'`),
    daily, goals, fails,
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
