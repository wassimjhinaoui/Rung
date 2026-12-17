// Water tank on a roof: a pump fills it, the house drains it.
import { between, type Machine, type Scenario } from './machine';

export const LOW_MARK = 0.25;
export const HIGH_MARK = 0.85;
export const PUMP_RATE = 0.3; // level per second
export const MAX_STARTS = 4;  // more pump starts than this in one test = chatter

interface W {
  level: number; starts: number; pumpWas: boolean;
  maintRun: number; alarmBad: number; alarm: boolean; pump: boolean;
}
export interface TankExt { draw: number; maint: boolean }
export interface TankExpect { checkAlarm: boolean }
export type TankScenario = Scenario<TankExt, { level: number }, TankExpect>;

export const tank: Machine<W, TankExt, { level: number }, TankExpect> = {
  id: 'tank',
  drive: {
    controls: [{ id: 'SHOWER', kind: 'toggle' }, { id: 'MAINT', kind: 'toggle' }],
    scenario: { id: 'drive', start: { level: 0.5 }, ext: () => ({ draw: 0.03, maint: false }), duration: Infinity, expect: { checkAlarm: false } },
    makeExt: () => (c) => ({ draw: c.SHOWER ? 0.12 : 0.03, maint: !!c.MAINT }),
  },
  inputs: ['LO', 'HI', 'MAINT'],
  outputs: ['PUMP', 'ALARM'],
  init: (sc) => ({ level: sc.start.level, starts: 0, pumpWas: false, maintRun: 0, alarmBad: 0, alarm: false, pump: false }),
  sense: (w, ext) => ({ LO: w.level < LOW_MARK, HI: w.level > HIGH_MARK, MAINT: ext.maint }),
  act(w, o, ext, dt, sc) {
    w.pump = !!o.PUMP;
    w.alarm = !!o.ALARM;
    if (o.PUMP && !w.pumpWas) w.starts++;
    w.pumpWas = !!o.PUMP;
    if (w.starts > MAX_STARTS) return 'chatter';
    w.level += ((o.PUMP ? PUMP_RATE : 0) - ext.draw) * dt;
    if (w.level >= 1) return 'overflow';
    if (w.level <= 0) return 'dry';
    w.maintRun = ext.maint && o.PUMP ? w.maintRun + dt : 0;
    if (w.maintRun > 0.2) return 'maintRun';
    if (sc.expect.checkAlarm) {
      const want = w.level < LOW_MARK && ext.maint;
      w.alarmBad = !!o.ALARM !== want ? w.alarmBad + dt : 0;
      if (w.alarmBad > 0.5) return want ? 'noAlarm' : 'falseAlarm';
    }
    return null;
  },
  end: () => null,
  view: (w, ext) => ({ level: w.level, pump: w.pump, alarm: w.alarm, draw: ext.draw, maint: ext.maint }),
};

function sc(id: string, level: number, draw: number, duration: number, maint?: [number, number], checkAlarm = false): TankScenario {
  return {
    id,
    start: { level },
    duration,
    expect: { checkAlarm },
    ext: (t) => ({ draw, maint: !!maint && between(t, maint[0], maint[1]) }),
  };
}

export const TANK_SCENARIOS = {
  showers: sc('showers', 0.5, 0.12, 14),
  trickle: sc('trickle', 0.6, 0.03, 10),
  plumber: sc('plumber', 0.5, 0.05, 12, [1, 7]),
  plumberMidFill: sc('plumberMidFill', 0.2, 0.05, 8, [1, 6]),
  plumberAlarm: sc('plumberAlarm', 0.5, 0.05, 12, [1, 7], true),
  showersAlarm: sc('showersAlarm', 0.5, 0.12, 14, undefined, true),
};
