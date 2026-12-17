# Rung

Puzzle game: wire little machines with ladder logic, press Run, watch them work or break.

Four machines, each teaching new blocks:

1. Garage door: contacts (normally open and closed), coils, parallel branches.
2. Rooftop water tank: Set and Reset coils.
3. Pedestrian crossing: internal relays and on-delay timers.
4. Box packer: rising-edge contacts and counters.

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
  - `ladder.ts`: rungs, contacts, coils (out, set, reset, timer, counter), PLC-style scan.
  - `machine.ts`: what a machine provides, and the scenario runner that grades a ladder.
  - `garage.ts`, `tank.ts`, `crossing.ts`, `packer.ts`: one machine each, with its test scenarios.
  - `levels.ts`: levels, goals, which blocks each level unlocks, best-known contact counts.
  - `sim.test.ts`: a known-good ladder for every goal, plus typical mistakes that must fail.
- `src/i18n/`: all text, `en.ts` and `fr.ts` with the same keys (TypeScript checks this).
- `src/state.ts`: UI state as Preact signals; the save is kept in localStorage.
- `src/runner.ts`: plays test runs and the test drive loop, hands out achievements.
- `src/feedback.ts`: synthesized sounds and vibration. `src/share.ts`: ladder links.
- `src/ui/`: Preact screens (`Screens.tsx` for menu, levels, manual, settings; `Game.tsx`;
  `Ladder.tsx`; `Sheet.tsx`) and `scenes/`, one SVG drawing per machine, fed frames through a signal.
