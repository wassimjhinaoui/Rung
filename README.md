# Rung

Puzzle game: wire little machines with ladder logic, press Run, watch them work or break.

First level: the garage door, in four goals (open, close, pressed too much, mind the car).

## Run it

```
npm install
npm run dev      # also serves on your Wi-Fi, so phones on the same network can open it
npm test         # simulator unit tests
npm run build    # static site in dist/, deployable to any static host
```

## Layout

- `src/sim/`: game logic, pure TypeScript with unit tests, no UI code.
  - `ladder.ts`: rungs, contacts, PLC-style scan.
  - `garage.ts`: door physics, test scenarios, grader.
  - `levels.ts`: goals, failure messages, hints, best-known contact counts.
- `src/state.ts`: UI state as Preact signals; the save is kept in localStorage.
- `src/runner.ts`: plays test runs and the test drive loop; only writes signals.
- `src/ui/`: Preact components (`App`, `Ladder`, `Sheet`) plus `scene.ts`, the SVG
  garage, drawn directly for speed and fed frames through a signal.
