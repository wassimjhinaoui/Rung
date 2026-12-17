import { describe, expect, it } from 'vitest';
import { countContacts, emptySignals, evalRung, parseRung, scan, type Program } from './ladder';
import { DT, frameIndex, runScenario } from './garage';
import { GOALS } from './levels';

const prog = (...rungs: string[]): Program => rungs.map(parseRung);

function failsOf(p: Program, goal: number) {
  return GOALS[goal].scenarios.map((s) => [s.id, runScenario(p, s).fail]);
}

const REF = [
  prog('UP = (BTN | UP) & !TOP', 'DOWN = '),
  prog('UP = (BTN | UP) & !TOP & !DOWN', 'DOWN = (BTN & TOP | DOWN) & !BOT'),
  prog('UP = (BTN | UP) & !TOP & !DOWN', 'DOWN = (BTN & TOP | DOWN) & !BOT'),
  prog('UP = (BTN | UP) & !TOP & !DOWN', 'DOWN = (BTN & TOP | DOWN) & !BOT & !CAR'),
];

describe('ladder', () => {
  it('parses rows and series', () => {
    const r = parseRung('UP = (BTN & BOT | UP) & !TOP');
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toHaveLength(2);
    expect(r.series).toEqual([{ sig: 'TOP', nc: true }]);
  });

  it('treats an empty rung as open', () => {
    expect(evalRung({ coil: 'UP', rows: [[]], series: [] }, emptySignals())).toBe(false);
  });

  it('lets later rungs see coils solved earlier in the same scan', () => {
    const p = prog('UP = BTN', 'DOWN = UP');
    const s = scan(p, { ...emptySignals(), BTN: true });
    expect(s.DOWN).toBe(true);
  });
});

describe('reference solutions', () => {
  GOALS.forEach((g, i) => {
    it(`pass goal ${i + 1} at par`, () => {
      expect(failsOf(REF[i], i).filter(([, f]) => f)).toEqual([]);
      expect(countContacts(REF[i])).toBe(g.par);
    });
  });
});

describe('typical mistakes fail visibly', () => {
  it('no seal-in: door stalls', () => {
    expect(runScenario(prog('UP = BTN & !TOP', 'DOWN = '), GOALS[0].scenarios[0]).fail).toBe('stalled');
  });

  it('no top switch: motor overruns', () => {
    expect(runScenario(prog('UP = BTN | UP', 'DOWN = '), GOALS[0].scenarios[0]).fail).toBe('overTop');
  });

  it('empty program: nothing moves', () => {
    expect(runScenario(prog('UP = ', 'DOWN = '), GOALS[0].scenarios[0]).fail).toBe('noMove');
  });

  it('naive toggle without interlock: both directions', () => {
    const p = prog('UP = (BTN | UP) & !TOP', 'DOWN = (BTN | DOWN) & !BOT');
    expect(failsOf(p, 1).map(([, f]) => f)).toContain('both');
  });

  it('no car eye: door hits the car', () => {
    expect(failsOf(REF[2], 3).map(([, f]) => f)).toContain('carHit');
  });
});

describe('playback', () => {
  it('never picks a frame before the first one', () => {
    // requestAnimationFrame can report a time a little before playback started
    expect(frameIndex(-5, 100)).toBe(0);
  });

  it('stops at the last frame', () => {
    expect(frameIndex(60_000, 100)).toBe(99);
  });

  it('advances one frame per tick', () => {
    expect(frameIndex(DT * 1000 * 10.5, 100)).toBe(10);
  });
});
