// Pedestrian crossing: car lights (green, yellow, red) and a walk light.
import { pressed, type Machine, type Scenario } from './machine';

export const MIN_YELLOW = 1.5;  // seconds of yellow needed before red
export const CROSS_TIME = 3.5;  // seconds a pedestrian needs to cross
export const MAX_WAIT = 12;     // pedestrian gives up after this
export const GLITCH = 0.15;     // short overlaps from scan order are forgiven
export const STOP_LINE = 0.42;  // car positions run 0..1 along the road
const CAR_SPEED = 0.22;

type PedState = 'none' | 'waiting' | 'crossing' | 'done';
interface W {
  ped: PedState; wait: number; cross: number;
  yellowRun: number; redWas: boolean; dark: number; overlap: number; walkGreen: number;
  yWas: boolean; steadyY: number; toggles: number;
  cars: number[]; lights: { G: boolean; Y: boolean; R: boolean; WALK: boolean };
}
export interface CrossExt { btn: boolean; night: boolean; ped: boolean }
export interface CrossExpect { end: 'green' | 'red' | 'blink'; walk: boolean }
export type CrossScenario = Scenario<CrossExt, null, CrossExpect>;

export const crossing: Machine<W, CrossExt, null, CrossExpect> = {
  id: 'crossing',
  drive: {
    controls: [{ id: 'BTN', kind: 'hold' }, { id: 'NIGHT', kind: 'toggle' }],
    scenario: { id: 'drive', start: null, ext: () => ({ btn: false, night: false, ped: false }), duration: Infinity, expect: { end: 'green', walk: false } },
    makeExt() {
      let ped = false;
      return (c) => {
        if (c.BTN) ped = true;
        return { btn: !!c.BTN, night: !!c.NIGHT, ped };
      };
    },
  },
  inputs: ['BTN', 'NIGHT'],
  outputs: ['GREEN', 'YELLOW', 'RED', 'WALK'],
  init: () => ({
    ped: 'none', wait: 0, cross: 0, yellowRun: 0, redWas: false, dark: 0, overlap: 0, walkGreen: 0,
    yWas: false, steadyY: 0, toggles: 0, cars: [0.05, 0.3, 0.7],
    lights: { G: false, Y: false, R: false, WALK: false },
  }),
  sense: (_w, ext) => ({ BTN: ext.btn, NIGHT: ext.night }),
  act(w, o, ext, dt, sc) {
    const G = !!o.GREEN, Y = !!o.YELLOW, R = !!o.RED, WALK = !!o.WALK;
    w.lights = { G, Y, R, WALK };

    // cars drive unless the light stops them at the line (cosmetic, but stops for red)
    const stop = R || (Y && !ext.night);
    const sorted = [...w.cars].sort((a, b) => a - b);
    w.cars = w.cars.map((x) => {
      const ahead = sorted.find((y) => y > x + 1e-6);
      const blockedByLine = stop && x < STOP_LINE && x + CAR_SPEED * dt >= STOP_LINE - 0.06;
      const blockedByCar = ahead !== undefined && ahead - x < 0.13;
      const nx = blockedByLine || blockedByCar ? x : x + CAR_SPEED * dt;
      return nx > 1.15 ? nx - 1.3 : nx;
    });

    if (ext.night) {
      if (G || R || WALK) return 'nightWrong';
      if (Y !== w.yWas) { w.toggles++; w.steadyY = 0; } else w.steadyY += dt;
      w.yWas = Y;
      if (w.steadyY > 1.5) return 'noBlink';
      return null;
    }

    const n = +G + +Y + +R;
    w.overlap = n > 1 ? w.overlap + dt : 0;
    if (w.overlap > GLITCH) return 'twoLights';
    w.dark = n === 0 ? w.dark + dt : 0;
    if (w.dark > 0.5) return 'dark';
    w.walkGreen = WALK && (G || Y) ? w.walkGreen + dt : 0;
    if (w.walkGreen > GLITCH) return 'walkOnGreen';

    if (Y) w.yellowRun += dt;
    else if (G) w.yellowRun = 0;
    if (R && !w.redWas && w.yellowRun < MIN_YELLOW) return 'noYellow';
    w.redWas = R;

    if (ext.ped && w.ped === 'none') w.ped = 'waiting';
    if (w.ped === 'waiting') {
      w.wait += dt;
      if (WALK) w.ped = 'crossing';
      else if (sc.expect.walk && w.wait > MAX_WAIT) return 'gaveUp';
    }
    if (w.ped === 'crossing') {
      w.cross += dt;
      if ((G || Y) && w.cross > GLITCH) return 'pedHit';
      if (w.cross >= CROSS_TIME) w.ped = 'done';
    }
    return null;
  },
  end(w, o, sc) {
    const e = sc.expect;
    if (e.end === 'blink') return w.toggles >= 4 ? null : 'noBlink';
    if (e.walk && w.ped !== 'done') return 'gaveUp';
    if (e.end === 'red') return o.RED ? null : 'notRed';
    return o.GREEN ? null : 'jam';
  },
  view: (w, ext) => ({
    ...w.lights, cars: [...w.cars], night: ext.night, ped: w.ped,
    pedK: w.ped === 'crossing' ? w.cross / CROSS_TIME : w.ped === 'done' ? 1 : 0,
  }),
};

function sc(id: string, o: { presses?: number[]; pedAt?: number; night?: boolean; duration: number; end: CrossExpect['end']; walk?: boolean }): CrossScenario {
  return {
    id,
    start: null,
    duration: o.duration,
    expect: { end: o.end, walk: !!o.walk },
    ext: (t) => ({
      btn: pressed(t, o.presses ?? []),
      night: !!o.night,
      ped: o.pedAt !== undefined && t >= o.pedAt,
    }),
  };
}

export const CROSS_SCENARIOS = {
  quiet: sc('quiet', { duration: 4, end: 'green' }),
  stop: sc('stop', { presses: [1.5], pedAt: 1.2, duration: 6, end: 'red' }),
  walk: sc('walk', { presses: [1.5], pedAt: 1.2, duration: 14, end: 'green', walk: true }),
  impatient: sc('impatient', { presses: [1.5, 2.5, 5], pedAt: 1.2, duration: 14, end: 'green', walk: true }),
  night: sc('night', { night: true, duration: 8, end: 'blink' }),
};
