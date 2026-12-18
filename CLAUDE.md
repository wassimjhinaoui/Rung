# Rung: notes for Claude

Rung is a mobile-first web puzzle game: wire machines with ladder logic, press Run, watch them
work or break. Ten levels (garage, tank, crossing, packer, carwash, mixer, starter, sump, sorter,
compressor),
English and French. See README.md for the level checklist.

## About the owner

- Industrial and automation engineer in Tunisia. Knows PLCs well.
- Wants short, plain explanations. Say when something is a guess. Push back on real problems.
- Prefers visuals over text.

## Rules

- **Never add a Co-Authored-By line to commits.**
- Commit and push to `main` once a change works; every push deploys (see below).
- Before visiting the live site in a test browser, open it once with `?nostats`
  (or set `settings.stats=false`), so test visits are not counted as players.
- Players are never asked for permissions. No IP addresses are stored; country comes only
  from the device time zone. The owner declined IP-based location and said a PWA is too early.
- Don't use the owner's work domain for anything Rung; ask if a domain is needed.

## Stack and commands

Preact, @preact/signals, Vite 8, TypeScript, Vitest. Node is needed.

- `npm run dev`: dev server (port 5175 in `.claude/launch.json` if present)
- `npm test`: simulator tests. Every level has a reference answer per goal in
  `src/sim/sim.test.ts`; its contact count is the par for stars.
- `npm run build`: type check and build

Deploy: every push to `main` runs `.github/workflows/deploy.yml` (tsc, vitest, build) and
publishes to GitHub Pages: https://wassimjhinaoui.github.io/Rung/

## How the code is laid out

- `src/sim/ladder.ts`: the PLC. A rung is (parallel rows OR'd) AND series contacts; a parallel
  group is only allowed at the start of a rung. Rungs are solved top to bottom. `parseRung`
  reads text like `"S M1 = (A | B) & !C"`, `"TON T1 3 = M1"`, `"CTU C1 3 = ^EYE"`, `"S COMP = P<6"`
  (`!` normally closed, `^` rising edge, `P<6` / `P>8` compare on an analog input).
- `src/sim/<machine>.ts`: each machine's physics, failure codes and scenarios.
- `src/sim/levels.ts`: levels, goals, par, and `introduces` (blocks a goal first needs).
- `src/sim/hints.ts`: a fix diagram for every failure code.
- `src/sim/jobs.ts`: Repair shop jobs (a buggy ladder, one goal's tests, the fix as par).
  `sim.test.ts` checks every bug fails with its code and every fix passes.
- `src/sim/st.ts`: converts a ladder to IEC 61131-3 Structured Text ("Show as code").
- `src/i18n/en.ts`, `fr.ts`: all text. `t()` supports plurals: `{n|one|many}`.
- `src/ui/`: screens, ladder editor, bottom sheets, guide (`Coach.tsx`), scenes per machine.

## Stats server (owner's VPS, a work server)

- SSH alias `wassim-vps`. The key and `~/.ssh/config` entry must be set up on each PC by the owner.
- The collector (`collector/`) runs in Docker behind nginx; its public address is the
  `VITE_STATS_URL` in `.env.production` (dashboard at `/dash`, basic auth).
  Files live in `~/rung-stats/` on the server.
- The dashboard password lives only on the server. Never print it or copy it off the server.
- The server also hosts the owner's work services. Don't break them: back up before changing
  anything, run `nginx -t` before any reload, and roll back on failure. Downloading files onto the server needs the owner's permission.
- `sudo -n docker ...` is needed for Docker.
- Leave the server's other certificates and configs alone unless the owner asks.

Updating the collector: copy `collector/server.mjs` and `dash.mjs` to `~/rung-stats/` with scp,
then on the server run `sudo -n docker compose -p rung-stats up -d --build` in that folder and
check that `/dash` answers 200. Run multi-line server commands as a script piped over ssh
(`Get-Content -Raw script.sh | ssh wassim-vps "sed 's/\r$//' | bash -s"`), since inline `$`
quoting breaks in PowerShell. Keep such scripts out of the repo, which is public.

After adding or renaming levels or failure codes: `node collector/make-labels.mjs`, upload
`collector/labels.json` with scp, then rebuild.
