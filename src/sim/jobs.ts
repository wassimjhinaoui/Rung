// Repair shop: "the previous programmer left this". Each job is a machine with a
// ladder that has one bug. The tests come from one of the level's goals; the fix
// is the level's reference answer, and its contact count is the par.
import type { Program } from './ladder';
import { parseRung } from './ladder';
import type { LevelId } from './levels';

export interface Job {
  id: string;
  level: LevelId;
  /** whose tests the repaired ladder must pass */
  goal: number;
  bug: string[];
  fix: string[];
  /** what the bug does, for the tests */
  breaks: string;
}

export const JOBS: Job[] = [
  {
    id: 'doorSlam', level: 'garage', goal: 2, breaks: 'overBottom',
    bug: ['UP = (BTN | UP) & !TOP & !DOWN', 'DOWN = (BTN & TOP | DOWN)'],
    fix: ['UP = (BTN | UP) & !TOP & !DOWN', 'DOWN = (BTN & TOP | DOWN) & !BOT'],
  },
  {
    id: 'plumber', level: 'tank', goal: 1, breaks: 'maintRun',
    bug: ['S PUMP = LO & !MAINT', 'R PUMP = HI'],
    fix: ['S PUMP = LO & !MAINT', 'R PUMP = HI | MAINT'],
  },
  {
    id: 'twoLights', level: 'crossing', goal: 0, breaks: 'twoLights',
    bug: ['S M1 = BTN', 'TON T1 2 = M1', 'GREEN = !M1', 'YELLOW = M1', 'RED = T1'],
    fix: ['S M1 = BTN', 'TON T1 2 = M1', 'GREEN = !M1', 'YELLOW = M1 & !T1', 'RED = T1'],
  },
  {
    id: 'crateFull', level: 'packer', goal: 1, breaks: 'overflow',
    bug: ['CTU C1 3 = EYE', 'BELT = (START | BELT) & !STOP', 'FULL = C1'],
    fix: ['CTU C1 3 = EYE', 'BELT = (START | BELT) & !STOP & !C1', 'FULL = C1'],
  },
  {
    id: 'driveOff', level: 'carwash', goal: 2, breaks: 'emptyBay',
    bug: ['S M1 = BTN & CAR', 'TON T1 3 = M1', 'SOAP = M1 & !T1', 'TON T2 3 = T1', 'RINSE = T1 & !T2',
      'TON T3 4 = T2', 'DRY = T2 & !T3', 'R M1 = T3'],
    fix: ['S M1 = BTN & CAR', 'TON T1 3 = M1', 'SOAP = M1 & !T1', 'TON T2 3 = T1', 'RINSE = T1 & !T2',
      'TON T3 4 = T2', 'DRY = T2 & !T3', 'R M1 = (T3 | !CAR)'],
  },
  {
    id: 'holdStart', level: 'mixer', goal: 0, breaks: 'notFull',
    bug: ['FILL = START & !HI'],
    fix: ['FILL = (START | FILL) & !HI'],
  },
  {
    id: 'changeover', level: 'starter', goal: 1, breaks: 'short',
    bug: ['KM = (START | KM) & !STOP', 'TON T1 3 = KM', 'KY = KM', 'KD = T1'],
    fix: ['KM = (START | KM) & !STOP', 'TON T1 3 = KM', 'KY = KM & !T1', 'KD = T1'],
  },
  {
    id: 'bothPumps', level: 'sump', goal: 1, breaks: 'twoPumps',
    bug: ['S M1 = P1', 'R M1 = P2', 'S P1 = HI & !M1', 'S P2 = HI & M1', 'R P1 = !LO', 'R P2 = !LO'],
    fix: ['S M1 = P1', 'R M1 = P2', 'S P1 = HI & !M1 & !P2', 'S P2 = HI & M1 & !P1', 'R P1 = !LO', 'R P2 = !LO'],
  },
  {
    id: 'pushAll', level: 'sorter', goal: 1, breaks: 'wrongBox',
    bug: ['S M1 = TALL', 'S PUSH = EYE & M1', 'R PUSH = OUT', 'BELT = IN'],
    fix: ['S M1 = TALL', 'S PUSH = EYE & M1', 'R PUSH = OUT', 'R M1 = OUT', 'BELT = IN'],
  },
  {
    id: 'lowAir', level: 'compressor', goal: 1, breaks: 'lowAir',
    bug: ['S COMP = P<6', 'R COMP = P<8'],
    fix: ['S COMP = P<6', 'R COMP = P>8'],
  },
];

export const jobById = (id: string) => JOBS.find((j) => j.id === id);
export const bugProgram = (j: Job): Program => j.bug.map(parseRung);
export const fixProgram = (j: Job): Program => j.fix.map(parseRung);
