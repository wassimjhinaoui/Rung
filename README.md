# Rung

Puzzle game: wire little machines with ladder logic, press Run, watch them work or break.

Ten machines. The first five each teach new blocks, the next four use
everything together, and the tenth adds compare blocks on an analog value:

1. Garage door: contacts (normally open and closed), coils, parallel branches.
2. Rooftop water tank: Set and Reset coils.
3. Pedestrian crossing: internal relays and on-delay timers.
4. Box packer: rising-edge contacts and counters.
5. Car wash: off-delay timers.
6. Paint mixer: a batch run as a chain of steps.
7. Star-delta starter: seal-in, timed changeover, contactor dead time, overload trip.
8. Sump pumps: duty and standby pumps that take turns, cover a trip, and both run in a storm.
9. Sorter: a pneumatic pusher with end-of-stroke switches, a tracked part, and a stuck-cylinder alarm.
10. Air compressor: compare contacts on a pressure reading, hysteresis against short-cycling, a broken-wire fault.

Live at https://wassimjhinaoui.github.io/Rung/. Every push to `main` deploys there.
Open it once with `?nostats` on your own devices so you are not counted as a player.

There is a menu, a level map, a manual (blocks, machines, a collection of every
failure you have caused, achievements), settings (English or French, sound,
vibration, animation speed), and ladders can be shared as a link.

## Run it

```
npm install
npm run dev      # also serves on your Wi-Fi, so phones on the same network can open it
npm test         # simulator unit tests
npm run build    # static site in dist/, deployable to any static host
```

## Layout

- `src/sim/`: game logic, pure TypeScript with unit tests, no UI code.
  - `ladder.ts`: rungs, contacts, coils (out, set, reset, on-delay and off-delay timers, counter), PLC-style scan.
  - `machine.ts`: what a machine provides, and the scenario runner that grades a ladder.
  - `garage.ts`, `tank.ts`, `crossing.ts`, `packer.ts`, `carwash.ts`, `mixer.ts`, `starter.ts`, `sump.ts`, `sorter.ts`, `compressor.ts`:
    one machine each, with its test scenarios.
  - `levels.ts`: levels, goals, which blocks each level unlocks, best-known contact counts.
  - `sim.test.ts`: a known-good ladder for every goal, plus typical mistakes that must fail.
- `src/i18n/`: all text, `en.ts` and `fr.ts` with the same keys (TypeScript checks this).
- `src/state.ts`: UI state as Preact signals; the save is kept in localStorage.
- `src/runner.ts`: plays test runs and the test drive loop, hands out achievements.
- `src/feedback.ts`: synthesized sounds and vibration. `src/share.ts`: ladder links.
- `src/ui/`: Preact screens (`Screens.tsx` for menu, levels, manual, settings; `Game.tsx`;
  `Ladder.tsx`; `Sheet.tsx`) and `scenes/`, one SVG drawing per machine, fed frames through a signal.

## Adding a level

1. `src/sim/<machine>.ts`: the machine (inputs, outputs, physics, failure codes) and its scenarios.
2. `src/sim/levels.ts`: add the id to `LevelId`, the level to `LEVELS`, its codes to `DISASTERS`.
   A goal that first needs a block lists it in `introduces`, which shows a "New for this goal" chip.
3. `src/sim/sim.test.ts`: a reference ladder per goal (its contact count is the par) and the
   typical mistakes that must fail with the right code.
4. `src/sim/hints.ts`: a fix diagram for every failure code.
5. `src/i18n/en.ts` and `fr.ts`: name, signals, goals, tests, scenarios, failures.
6. `src/ui/scenes/<machine>.ts`, registered in `scenes/index.ts`, plus its styles in `style.css`.
7. `node collector/make-labels.mjs`, then upload `collector/labels.json` to the stats server.

Players who finished the game before a level existed get it unlocked on their next visit.
