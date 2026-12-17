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

- `src/sim/ladder.ts`: ladder logic (rungs, contacts, PLC-style scan). Pure TypeScript.
- `src/sim/garage.ts`: door physics, test scenarios, grader. Pure TypeScript.
- `src/sim/levels.ts`: goals, failure messages, hints, best-known contact counts.
- `src/ui/`: SVG scene, ladder editor, contact picker sheet.
- `src/main.ts`: game flow (edit, run tests, test drive), saved in localStorage.
