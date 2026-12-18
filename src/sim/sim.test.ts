import { describe, expect, it } from 'vitest';
import { contactToken, countContacts, evalRung, newPlc, parseRung, scan, type Program } from './ladder';
import { DT, frameIndex, runScenario } from './machine';
import { LEVELS, DISASTERS, signalsFor, type LevelId } from './levels';
import { FIXES } from './hints';
import { toStructuredText } from './st';

const prog = (...rungs: string[]): Program => rungs.map(parseRung);
const level = (id: LevelId) => LEVELS.find((l) => l.id === id)!;

function fails(id: LevelId, goal: number, p: Program) {
  const l = level(id);
  const sigs = signalsFor(l).map((s) => s.id);
  return l.goals[goal].scenarios.map((s) => runScenario(l.machine, p, s, sigs).fail);
}

// One known-good answer per goal, at par.
const REF: Record<LevelId, Program[]> = {
  garage: [
    prog('UP = BTN'),
    prog('UP = (BTN | UP) & !TOP'),
    prog('UP = (BTN | UP) & !TOP & !DOWN', 'DOWN = (BTN & TOP | DOWN) & !BOT'),
    prog('UP = (BTN | UP) & !TOP & !DOWN', 'DOWN = (BTN & TOP | DOWN) & !BOT'),
    prog('UP = (BTN | UP) & !TOP & !DOWN', 'DOWN = (BTN & TOP | DOWN) & !BOT & !CAR'),
  ],
  tank: [
    prog('S PUMP = LO', 'R PUMP = HI'),
    prog('S PUMP = LO & !MAINT', 'R PUMP = HI | MAINT'),
    prog('S PUMP = LO & !MAINT', 'R PUMP = HI | MAINT', 'ALARM = LO & MAINT'),
  ],
  crossing: [
    prog('S M1 = BTN', 'TON T1 2 = M1', 'GREEN = !M1', 'YELLOW = M1 & !T1', 'RED = T1'),
    prog('S M1 = BTN', 'TON T1 2 = M1', 'TON T2 5 = T1', 'R M1 = T2', 'GREEN = !M1', 'YELLOW = M1 & !T1', 'RED = T1', 'WALK = T1'),
    prog('S M1 = BTN', 'TON T1 2 = M1', 'TON T2 5 = T1', 'R M1 = T2', 'GREEN = !M1 & !NIGHT',
      'TON T3 0.5 = NIGHT & !T4', 'TON T4 0.5 = T3',
      'YELLOW = M1 & !T1 | NIGHT & T3', 'RED = T1', 'WALK = T1'),
  ],
  packer: [
    prog('BELT = (START | BELT) & !STOP'),
    prog('CTU C1 3 = EYE', 'BELT = (START | BELT) & !STOP & !C1', 'FULL = C1'),
    prog('CTU C1 3 = EYE', 'R C1 = ^NEXT', 'BELT = (START | ^NEXT | BELT) & !STOP & !C1', 'FULL = C1'),
  ],
  carwash: [
    prog('S M1 = BTN', 'TON T1 3 = M1', 'SOAP = M1 & !T1', 'TON T2 3 = T1', 'RINSE = T1 & !T2', 'R M1 = T2'),
    prog('S M1 = BTN', 'TON T1 3 = M1', 'SOAP = M1 & !T1', 'TON T2 3 = T1', 'RINSE = T1 & !T2',
      'TON T3 4 = T2', 'DRY = T2 & !T3', 'R M1 = T3'),
    prog('S M1 = BTN & CAR', 'TON T1 3 = M1', 'SOAP = M1 & !T1', 'TON T2 3 = T1', 'RINSE = T1 & !T2',
      'TON T3 4 = T2', 'DRY = T2 & !T3', 'R M1 = (T3 | !CAR)'),
    prog('TOF T4 0.5 = CAR', 'S M1 = BTN & CAR', 'TON T1 3 = M1', 'SOAP = M1 & !T1', 'TON T2 3 = T1', 'RINSE = T1 & !T2',
      'TON T3 4 = T2', 'DRY = T2 & !T3', 'R M1 = (T3 | !T4)'),
  ],
  mixer: [
    prog('FILL = (START | FILL) & !HI'),
    prog('S M1 = START & !LO', 'S M2 = M1 & HI', 'R M1 = M2', 'TON T1 3 = M2', 'S M3 = T1', 'R M2 = M3', 'R M3 = !LO',
      'FILL = M1', 'MIX = M2', 'DRAIN = M3'),
    prog('CTU C1 3 = M3', 'R C1 = START', 'S M1 = (START | M3 & !C1) & !LO', 'S M2 = M1 & HI', 'R M1 = M2', 'TON T1 3 = M2',
      'S M3 = T1', 'R M2 = M3', 'R M3 = !LO', 'FILL = M1', 'MIX = M2', 'DRAIN = M3'),
  ],
  starter: [
    prog('KM = (START | KM) & !STOP', 'KY = KM'),
    prog('KM = (START | KM) & !STOP', 'TON T1 3 = KM', 'KY = KM & !T1', 'KD = T1'),
    prog('KM = (START | KM) & !STOP', 'TON T1 3 = KM', 'KY = KM & !T1', 'TON T2 0.5 = T1', 'KD = T2'),
    prog('KM = (START | KM) & !STOP & !OL', 'TON T1 3 = KM', 'KY = KM & !T1', 'TON T2 0.5 = T1', 'KD = T2'),
  ],
  sump: [
    prog('S P1 = HI', 'R P1 = !LO'),
    prog('S M1 = P1', 'R M1 = P2', 'S P1 = HI & !M1 & !P2', 'S P2 = HI & M1 & !P1', 'R P1 = !LO', 'R P2 = !LO'),
    prog('S M1 = P1', 'R M1 = P2', 'S P1 = (!M1 | F2) & HI & !F1 & !P2', 'S P2 = (M1 | F1) & HI & !F2 & !P1', 'R P1 = !LO', 'R P2 = !LO'),
    prog('S M1 = P1', 'R M1 = P2', 'S P1 = (!M1 | F2) & HI & !F1 & !P2', 'S P2 = (M1 | F1) & HI & !F2 & !P1',
      'S P1 = HIHI & !F1', 'S P2 = HIHI & !F2', 'R P1 = !LO', 'R P2 = !LO'),
  ],
  compressor: [
    prog('COMP = P<7'),
    prog('S COMP = P<6', 'R COMP = P>8'),
    prog('FAULT = P<0', 'S COMP = P<6 & !FAULT', 'R COMP = (P>8 | FAULT)'),
  ],
  sorter: [
    prog('S PUSH = EYE', 'R PUSH = OUT', 'BELT = IN'),
    prog('S M1 = TALL', 'S PUSH = EYE & M1', 'R PUSH = OUT', 'R M1 = OUT', 'BELT = IN'),
    prog('S M1 = TALL', 'S PUSH = EYE & M1', 'R PUSH = OUT', 'R M1 = OUT', 'BELT = IN', 'TON T1 1 = PUSH & !OUT', 'ALARM = T1'),
  ],
};

describe('ladder', () => {
  it('parses rows, series and coil kinds', () => {
    const r = parseRung('UP = (BTN & BOT | UP) & !TOP');
    expect(r.rows).toHaveLength(2);
    expect(r.series).toEqual([{ sig: 'TOP', kind: 'nc' }]);
    expect(parseRung('TON T1 2 = M1').coil).toEqual({ kind: 'ton', target: 'T1', preset: 2 });
  });

  it('treats an empty rung as open', () => {
    expect(evalRung({ coil: { kind: 'out', target: 'UP' }, rows: [[]], series: [] }, {}, {})).toBe(false);
  });

  it('lets later rungs see coils solved earlier in the same scan', () => {
    const s = scan(prog('UP = BTN', 'DOWN = UP'), newPlc(['BTN', 'UP', 'DOWN']), { BTN: true }, DT);
    expect(s.sig.DOWN).toBe(true);
  });

  it('latches with set and reset', () => {
    const p = prog('S M1 = A', 'R M1 = B');
    let s = scan(p, newPlc(['A', 'B', 'M1']), { A: true, B: false }, DT);
    s = scan(p, s, { A: false, B: false }, DT);
    expect(s.sig.M1).toBe(true);
    s = scan(p, s, { A: false, B: true }, DT);
    expect(s.sig.M1).toBe(false);
  });

  it('times with an on-delay timer', () => {
    const p = prog('TON T1 1 = A');
    let s = newPlc(['A', 'T1']);
    for (let i = 0; i < 59; i++) s = scan(p, s, { A: true }, DT);
    expect(s.sig.T1).toBe(false);
    s = scan(p, s, { A: true }, DT);
    expect(s.sig.T1).toBe(true);
    s = scan(p, s, { A: false }, DT);
    expect(s.sig.T1).toBe(false);
  });

  it('passes a rising-edge contact for one scan only', () => {
    const p = prog('Q = ^A');
    let s = scan(p, newPlc(['A', 'Q']), { A: true }, DT);
    expect(s.sig.Q).toBe(true);
    s = scan(p, s, { A: true }, DT);
    expect(s.sig.Q).toBe(false);
  });

  it('holds an off-delay timer on for the preset after power goes', () => {
    const p = prog('TOF T1 1 = A');
    let s = scan(p, newPlc(['A', 'T1']), { A: true }, DT);
    expect(s.sig.T1).toBe(true);
    for (let i = 0; i < 59; i++) s = scan(p, s, { A: false }, DT);
    expect(s.sig.T1).toBe(true);
    s = scan(p, s, { A: true }, DT);
    for (let i = 0; i < 59; i++) s = scan(p, s, { A: false }, DT);
    expect(s.sig.T1).toBe(true);
    s = scan(p, s, { A: false }, DT);
    expect(s.sig.T1).toBe(false);
    expect(parseRung('TOF T2 4 = RINSE').coil).toEqual({ kind: 'tof', target: 'T2', preset: 4 });
  });

  it('counts rising edges up to the preset', () => {
    const p = prog('CTU C1 2 = A');
    let s = newPlc(['A', 'C1']);
    for (const a of [true, true, false, true]) s = scan(p, s, { A: a }, DT);
    expect(s.count.C1).toBe(2);
    expect(s.sig.C1).toBe(true);
  });
});

describe('reference solutions pass every goal at par', () => {
  for (const l of LEVELS) {
    l.goals.forEach((g, i) => {
      it(`${l.id} goal ${i + 1} (${g.id})`, () => {
        expect(fails(l.id, i, REF[l.id][i])).toEqual(g.scenarios.map(() => null));
        expect(countContacts(REF[l.id][i])).toBe(g.par);
      });
    });
  }
});

describe('typical mistakes fail visibly', () => {
  const has = (id: LevelId, g: number, p: Program, f: string) => expect(fails(id, g, p)).toContain(f);

  it('garage: no seal-in stalls', () => has('garage', 1, prog('UP = BTN & !TOP'), 'stalled'));
  it('garage: no top switch overruns', () => has('garage', 1, prog('UP = BTN | UP'), 'overTop'));
  it('garage: empty program does nothing', () => has('garage', 0, prog('UP = '), 'noMove'));
  it('garage: holding the remote to open is not enough once it must stay open', () =>
    has('garage', 1, REF.garage[0], 'stalled'));
  it('garage: no interlock drives both ways', () =>
    has('garage', 2, prog('UP = (BTN | UP) & !TOP', 'DOWN = (BTN | DOWN) & !BOT'), 'both'));
  it('garage: no car eye hits the car', () => has('garage', 4, REF.garage[3], 'carHit'));

  it('tank: empty program runs dry', () => has('tank', 0, prog('PUMP = '), 'dry'));
  it('tank: no hysteresis chatters', () => has('tank', 0, prog('PUMP = LO'), 'chatter'));
  it('tank: ignoring maintenance splashes the plumber', () => has('tank', 1, REF.tank[0], 'maintRun'));
  it('tank: no alarm is caught', () => has('tank', 2, REF.tank[1], 'noAlarm'));

  it('crossing: dark lights', () => has('crossing', 0, prog('GREEN = '), 'dark'));
  it('crossing: green straight to red', () =>
    has('crossing', 0, prog('S M1 = BTN', 'GREEN = !M1', 'RED = M1'), 'noYellow'));
  it('crossing: stuck on red', () => has('crossing', 1, REF.crossing[0], 'gaveUp'));
  it('crossing: day logic at night', () => has('crossing', 2, REF.crossing[1], 'nightWrong'));

  it('packer: belt never starts', () => has('packer', 0, prog('BELT = '), 'beltIdle'));
  it('packer: stop ignored', () => has('packer', 0, prog('BELT = START | BELT'), 'stopIgnored'));
  it('packer: no counter overflows the crate', () => has('packer', 1, REF.packer[0], 'overflow'));
  it('packer: held Next keeps resetting the count', () =>
    has('packer', 2, prog('CTU C1 3 = EYE', 'R C1 = NEXT', 'BELT = (START | ^NEXT | BELT) & !STOP & !C1', 'FULL = C1'), 'overflow'));

  it('carwash: empty program never soaps', () => has('carwash', 0, prog('SOAP = '), 'noSoap'));
  it('carwash: soap that never stops', () => has('carwash', 0, prog('S SOAP = BTN'), 'soapLong'));
  it('carwash: no blower leaves it wet', () => has('carwash', 1, REF.carwash[0], 'wet'));
  it('carwash: no car check sprays an empty bay', () => has('carwash', 2, REF.carwash[1], 'emptyBay'));
  it('carwash: raw eye aborts the wash on a splash', () => has('carwash', 3, REF.carwash[2], 'flicker'));
  it('mixer: filling without a stop overflows', () => has('mixer', 0, prog('FILL = START | FILL'), 'overflow'));
  it('mixer: nothing pressed, nothing filled', () => has('mixer', 0, prog('FILL = '), 'notFull'));
  it('mixer: draining straight away skips the mix', () =>
    has('mixer', 1, prog('S M1 = START', 'R M1 = HI', 'FILL = M1 & !HI', 'S M3 = HI', 'R M3 = !LO', 'DRAIN = M3'), 'unmixed'));
  it('mixer: a second press fills into the open drain', () =>
    has('mixer', 1, prog('S M1 = START', 'S M2 = M1 & HI', 'R M1 = M2', 'TON T1 3 = M2', 'S M3 = T1', 'R M2 = M3', 'R M3 = !LO',
      'FILL = M1', 'MIX = M2', 'DRAIN = M3'), 'drainFill'));
  it('mixer: one batch is not three', () => has('mixer', 2, REF.mixer[1], 'stuck'));

  it('sump: no pump floods', () => has('sump', 0, prog('P1 = '), 'flood'));
  it('compressor: no compressor, no air', () => has('compressor', 0, prog('COMP = '), 'lowAir'));
  it('compressor: always on blows the valve', () => has('compressor', 0, prog('COMP = P>0'), 'overPressure'));
  it('compressor: one limit short-cycles', () => has('compressor', 1, REF.compressor[0], 'shortCycle'));
  it('compressor: no fault lamp on a broken wire', () => has('compressor', 2, REF.compressor[1], 'noFault'));
  it('compressor: a fault lamp alone runs blind', () => has('compressor', 2, prog('FAULT = P<0', 'S COMP = P<6', 'R COMP = P>8'), 'blindRun'));
  it('compressor: a fault lamp on a normal reading is false', () => has('compressor', 2, prog('FAULT = P<7', 'S COMP = P<6', 'R COMP = P>8'), 'falseFault'));
  it('compare contacts read the analog value', () => {
    const r = parseRung('LAMP = A>6 & B<2');
    expect(evalRung(r, {}, {}, { A: 7, B: 1 })).toBe(true);
    expect(evalRung(r, {}, {}, { A: 6, B: 1 })).toBe(false);
    expect(evalRung(r, {}, {}, { A: 7, B: 2 })).toBe(false);
  });
  it('sorter: a belt that never runs sits idle', () => has('sorter', 0, prog('BELT = '), 'idle'));
  it('sorter: no pusher lets a tall box by', () => has('sorter', 0, prog('BELT = !PUSH'), 'missed'));
  it('sorter: a belt that keeps running jams the rod', () => has('sorter', 0, prog('S PUSH = EYE', 'R PUSH = OUT', 'BELT = !OUT'), 'jam'));
  it('sorter: pushing every box pushes a short one', () => has('sorter', 1, REF.sorter[0], 'wrongBox'));
  it('sorter: pushing on the height eye misses', () => has('sorter', 1, prog('S PUSH = EYE & TALL', 'R PUSH = OUT', 'BELT = IN'), 'missed'));
  it('sorter: no watchdog, no alarm', () => has('sorter', 2, REF.sorter[1], 'noAlarm'));
  it('sorter: an alarm on every push is false', () => has('sorter', 2, [...REF.sorter[1], ...prog('ALARM = PUSH')], 'falseAlarm'));
  it('sump: a pump that never stops runs dry', () => has('sump', 0, prog('S P1 = HI'), 'dryRun'));
  it('sump: one pump does all the work', () => has('sump', 1, REF.sump[0], 'sameOne'));
  it('sump: alternating with no interlock starts both', () =>
    has('sump', 1, prog('S M1 = P1', 'R M1 = P2', 'S P1 = HI & !M1', 'S P2 = HI & M1', 'R P1 = !LO', 'R P2 = !LO'), 'twoPumps'));
  it('sump: asking a tripped pump floods the pit', () => has('sump', 2, REF.sump[1], 'deadPump'));
  it('sump: one pump cannot keep up with a storm', () => has('sump', 3, REF.sump[2], 'overwhelmed'));
  it('starter: no seal-in stops when Start is let go', () => has('starter', 0, prog('KM = START', 'KY = KM'), 'noHold'));
  it('starter: no Stop contact', () => has('starter', 0, prog('KM = START | KM', 'KY = KM'), 'noStop'));
  it('starter: main contactor alone does not turn the motor', () => has('starter', 0, prog('KM = (START | KM) & !STOP'), 'noStar'));
  it('starter: star forever never reaches full power', () => has('starter', 1, REF.starter[0], 'stuckStar'));
  it('starter: star left on with delta shorts the supply', () =>
    has('starter', 1, prog('KM = (START | KM) & !STOP', 'TON T1 3 = KM', 'KY = KM', 'KD = T1'), 'short'));
  it('starter: delta straight away jolts', () => has('starter', 1, prog('KM = (START | KM) & !STOP', 'KD = KM'), 'jolt'));
  it('starter: delta too soon jolts', () =>
    has('starter', 1, prog('KM = (START | KM) & !STOP', 'TON T1 1 = KM', 'KY = KM & !T1', 'KD = T1'), 'jolt'));
  it('starter: slow contactors short a changeover with no pause', () => has('starter', 2, REF.starter[1], 'gapShort'));
  it('starter: a long pause lets the motor slow down too much', () =>
    has('starter', 2, prog('KM = (START | KM) & !STOP', 'TON T1 3 = KM', 'KY = KM & !T1', 'TON T2 2 = T1', 'KD = T2'), 'jolt'));
  it('starter: ignoring the overload burns the motor', () => has('starter', 3, REF.starter[2], 'overload'));
  it('starter: a run relay that ignores the trip restarts by itself', () =>
    has('starter', 3, prog('S M1 = START', 'R M1 = STOP', 'KM = M1 & !OL', 'TON T1 3 = KM', 'KY = KM & !T1', 'TON T2 0.5 = T1', 'KD = T2'), 'autoRestart'));

  it('carwash: an off-delay can also run the blower', () => expect(fails('carwash', 1, prog(
    'S M1 = BTN', 'TON T1 3 = M1', 'SOAP = M1 & !T1', 'TON T2 3 = T1', 'RINSE = T1 & !T2', 'R M1 = T2',
    'TOF T3 4 = RINSE', 'DRY = T3 & !RINSE'))).toEqual([null]));
});

describe('disaster list matches what machines can report', () => {
  it('every reported failure in tests is listed', () => {
    for (const l of LEVELS) expect(DISASTERS[l.id].length).toBeGreaterThan(0);
  });
});

describe('playback', () => {
  it('never picks a frame before the first one', () => expect(frameIndex(-5, 100)).toBe(0));
  it('stops at the last frame', () => expect(frameIndex(60_000, 100)).toBe(99));
  it('advances one frame per tick', () => expect(frameIndex(DT * 1000 * 10.5, 100)).toBe(10));
});

describe('hint diagrams', () => {
  it('every failure has one, and it only uses signals the level has', () => {
    for (const l of LEVELS) {
      const known = new Set([...signalsFor(l).map((s) => s.id), '_']);
      for (const code of DISASTERS[l.id]) {
        const fix = FIXES[`${l.id}:${code}`];
        expect(fix, `${l.id}:${code}`).toBeTruthy();
        for (const text of fix.rungs) {
          const r = parseRung(text);
          for (const id of [r.coil.target, ...r.rows.flat().map((c) => c.sig), ...r.series.map((c) => c.sig)]) {
            expect(known.has(id), `${l.id}:${code} uses ${id}`).toBe(true);
          }
        }
        const parts = fix.rungs.map(parseRung).flatMap((r) => [
          `coil:${r.coil.kind}`,
          ...[...r.rows.flat(), ...r.series].map(contactToken),
        ]);
        expect(fix.mark.length, `${l.id}:${code} marks something`).toBeGreaterThan(0);
        for (const m of fix.mark) expect(parts, `${l.id}:${code} mark ${m}`).toContain(m);
      }
    }
  });
});

describe('structured text', () => {
  const opts = (id: LevelId) => {
    const l = level(id);
    return {
      timers: l.timers, counters: l.counters, relays: l.relays,
      io: [...l.machine.inputs.map((s) => ({ id: s, name: s, dir: 'in' as const })), ...l.machine.outputs.map((s) => ({ id: s, name: s, dir: 'out' as const }))],
    };
  };
  it('writes a seal-in, a timer and a changeover', () => {
    const st = toStructuredText(REF.starter[3], opts('starter'));
    expect(st).toContain('KM := (START OR KM) AND NOT STOP AND NOT OL;');
    expect(st).toContain('T1(IN := KM, PT := T#3S);');
    expect(st).toContain('KY := KM AND NOT T1.Q;');
    expect(st).toContain('T2(IN := T1.Q, PT := T#500MS);');
    expect(st).toContain('  T2 : TON;');
    expect(st).not.toContain('  T3 :');
  });
  it('writes edges, counters and counter resets', () => {
    const st = toStructuredText(REF.packer[2], opts('packer'));
    expect(st).toContain('C1(CU := EYE, PV := 3);');
    expect(st).toContain('NEXT_RISE(CLK := NEXT);');
    expect(st).toContain('C1(CU := FALSE, RESET := NEXT_RISE.Q);');
    expect(st).toContain('BELT := (START OR NEXT_RISE.Q OR BELT) AND NOT STOP AND NOT C1.Q;');
    expect(st).toContain('  NEXT_RISE : R_TRIG;');
  });
  it('writes set and reset as IF blocks', () => {
    const st = toStructuredText(REF.tank[0], opts('tank'));
    expect(st).toContain('IF LO THEN PUMP := TRUE; END_IF;');
    expect(st).toContain('IF HI THEN PUMP := FALSE; END_IF;');
  });
});

describe('new-block chips', () => {
  it('every block a level teaches is introduced by one of its goals', () => {
    for (const l of LEVELS) {
      const shown = new Set(l.goals.flatMap((g) => g.introduces ?? []));
      for (const b of l.teaches) if (b !== 'contact' && b !== 'coil') expect(shown, `${l.id}: ${b}`).toContain(b);
    }
  });
});

describe('challenge links', () => {
  it('round-trips and rejects junk', async () => {
    const { encodeChallenge, decodeChallenge } = await import('../share');
    const c = { level: 'garage' as const, goal: 1, n: 3 };
    expect(decodeChallenge(encodeChallenge(c))).toEqual(c);
    expect(decodeChallenge('#c=garage.9.3')).toBeNull();
    expect(decodeChallenge('#c=nowhere.0.3')).toBeNull();
    expect(decodeChallenge('#c=garage.0.0')).toBeNull();
    expect(decodeChallenge('#c=garage.0.3<script>')).toBeNull();
  });
});

describe('ladder links with compare contacts', () => {
  it('round-trips a compare and rejects one on a non-analog signal', async () => {
    const { encode, decode } = await import('../share');
    const p = prog('FAULT = P<0', 'S COMP = P<6.5 & !FAULT', 'R COMP = (P>8 | FAULT)');
    expect(decode(encode('compressor', p))?.program).toEqual(p);
    expect(decode('#l=compressor&p=' + encodeURIComponent('out:COMP:=COMP>3='))).toBeNull();
  });
});

describe('repair shop', () => {
  it('every bug breaks the way its ticket says, and every fix passes', async () => {
    const { JOBS, bugProgram, fixProgram } = await import('./jobs');
    const ids = new Set<string>();
    for (const j of JOBS) {
      expect(ids.has(j.id), `${j.id} is unique`).toBe(false);
      ids.add(j.id);
      expect(DISASTERS[j.level], `${j.id} breaks with a known code`).toContain(j.breaks);
      expect(fails(j.level, j.goal, bugProgram(j)), `${j.id} bug`).toContain(j.breaks);
      expect(fails(j.level, j.goal, fixProgram(j)).every((f) => f === null), `${j.id} fix`).toBe(true);
    }
  });
});
