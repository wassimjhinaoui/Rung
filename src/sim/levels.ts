// Levels, the blocks each one teaches, and goals. Text lives in i18n.
import type { CoilKind, ContactKind, Program, SignalId } from './ladder';
import type { Machine, Scenario } from './machine';
import { garage, GARAGE_SCENARIOS as G } from './garage';
import { tank, TANK_SCENARIOS as T } from './tank';
import { crossing, CROSS_SCENARIOS as C } from './crossing';
import { packer, PACK_SCENARIOS as P } from './packer';
import { carwash, WASH_SCENARIOS as W } from './carwash';
import { mixer, MIX_SCENARIOS as X } from './mixer';
import { starter, STAR_SCENARIOS as Y } from './starter';
import { sump, SUMP_SCENARIOS as Z } from './sump';
import { sorter, SORT_SCENARIOS as Q } from './sorter';
import { compressor, COMP_SCENARIOS as A } from './compressor';

export type LevelId = 'garage' | 'tank' | 'crossing' | 'packer' | 'carwash' | 'mixer' | 'starter' | 'sump' | 'sorter' | 'compressor';
export type BlockId = 'contact' | 'nc' | 'coil' | 'branch' | 'latch' | 'relay' | 'timer' | 'rise' | 'counter' | 'offdelay' | 'compare';

export interface Goal {
  id: string;
  scenarios: Scenario[];
  /** fewest contacts we know of; used for stars */
  par: number;
  /** blocks this goal is the first to need: shown as a "New" chip with a demo */
  introduces?: BlockId[];
}

export interface Level {
  id: LevelId;
  machine: Machine;
  goals: Goal[];
  /** blocks this level introduces; they unlock when you reach it */
  teaches: BlockId[];
  relays: SignalId[];
  timers: SignalId[];
  counters: SignalId[];
  start: Program;
}

const out = (target: SignalId): Program[number] => ({ coil: { kind: 'out', target }, rows: [[]], series: [] });

export const LEVELS: Level[] = [
  {
    id: 'garage',
    machine: garage,
    teaches: ['contact', 'nc', 'coil', 'branch'],
    relays: [], timers: [], counters: [],
    start: [out('UP'), out('DOWN')],
    goals: [
      { id: 'hold', scenarios: [G.holdOpen], par: 1 },
      { id: 'open', scenarios: [G.open], par: 3, introduces: ['branch', 'nc'] },
      { id: 'close', scenarios: [G.open, G.close, G.roundTrip], par: 8 },
      { id: 'pressed', scenarios: [G.open, G.close, G.midOpen, G.midClose, G.held], par: 8 },
      { id: 'car', scenarios: [G.open, G.close, G.midOpen, G.midClose, G.carParked, G.carPullsIn], par: 9 },
    ],
  },
  {
    id: 'tank',
    machine: tank,
    teaches: ['latch'],
    relays: [], timers: [], counters: [],
    start: [out('PUMP')],
    goals: [
      { id: 'fill', scenarios: [T.showers, T.trickle], par: 2, introduces: ['latch'] },
      { id: 'maint', scenarios: [T.showers, T.plumber, T.plumberMidFill], par: 4 },
      { id: 'alarm', scenarios: [T.showersAlarm, T.plumberAlarm], par: 6 },
    ],
  },
  {
    id: 'crossing',
    machine: crossing,
    teaches: ['relay', 'timer'],
    relays: ['M1', 'M2'], timers: ['T1', 'T2', 'T3', 'T4'], counters: [],
    start: [out('GREEN')],
    goals: [
      { id: 'stop', scenarios: [C.quiet, C.stop], par: 6, introduces: ['relay', 'timer'] },
      { id: 'walk', scenarios: [C.quiet, C.walk, C.impatient], par: 9 },
      { id: 'night', scenarios: [C.quiet, C.walk, C.night], par: 15 },
    ],
  },
  {
    id: 'packer',
    machine: packer,
    teaches: ['rise', 'counter'],
    relays: ['M1', 'M2'], timers: ['T1', 'T2'], counters: ['C1', 'C2'],
    start: [out('BELT')],
    goals: [
      { id: 'run', scenarios: [P.startStop], par: 3 },
      { id: 'count', scenarios: [P.three, P.earlyStop], par: 6, introduces: ['counter'] },
      { id: 'next', scenarios: [P.three, P.earlyStop, P.nextCrate], par: 8, introduces: ['rise'] },
    ],
  },
  {
    id: 'carwash',
    machine: carwash,
    teaches: ['offdelay'],
    relays: ['M1', 'M2'], timers: ['T1', 'T2', 'T3', 'T4'], counters: ['C1'],
    start: [out('SOAP'), out('RINSE')],
    goals: [
      { id: 'sequence', scenarios: [W.wash], par: 8 },
      { id: 'dry', scenarios: [W.washDry], par: 11 },
      { id: 'safe', scenarios: [W.washDry, W.noCar, W.driveOff], par: 13 },
      { id: 'splash', scenarios: [W.noCar, W.driveOff, W.splash], par: 14, introduces: ['offdelay'] },
    ],
  },
  {
    id: 'mixer',
    machine: mixer,
    teaches: [],
    relays: ['M1', 'M2', 'M3', 'M4'], timers: ['T1', 'T2'], counters: ['C1'],
    start: [out('FILL'), out('MIX'), out('DRAIN')],
    goals: [
      { id: 'fill', scenarios: [X.fill], par: 3 },
      { id: 'batch', scenarios: [X.batch, X.impatient], par: 12 },
      { id: 'three', scenarios: [X.three], par: 16 },
    ],
  },
  {
    id: 'starter',
    machine: starter,
    teaches: [],
    relays: ['M1', 'M2'], timers: ['T1', 'T2', 'T3'], counters: [],
    start: [out('KM'), out('KY'), out('KD')],
    goals: [
      { id: 'run', scenarios: [Y.start, Y.startStop], par: 4 },
      { id: 'delta', scenarios: [Y.full, Y.fullStop], par: 7 },
      { id: 'gap', scenarios: [Y.gap, Y.gapStop], par: 8 },
      { id: 'trip', scenarios: [Y.trip, Y.gapStop], par: 9 },
    ],
  },
  {
    id: 'sump',
    machine: sump,
    teaches: [],
    relays: ['M1', 'M2', 'M3'], timers: ['T1'], counters: ['C1'],
    start: [out('P1'), out('P2')],
    goals: [
      { id: 'pumpDown', scenarios: [Z.pumpDown], par: 2 },
      { id: 'turns', scenarios: [Z.turns], par: 10 },
      { id: 'trip', scenarios: [Z.turns, Z.trip1, Z.trip2], par: 14 },
      { id: 'storm', scenarios: [Z.turns, Z.trip2, Z.storm], par: 18 },
    ],
  },
  {
    id: 'sorter',
    machine: sorter,
    teaches: [],
    relays: ['M1', 'M2'], timers: ['T1', 'T2'], counters: ['C1'],
    start: [out('BELT'), out('PUSH')],
    goals: [
      { id: 'push', scenarios: [Q.tallOnly], par: 3 },
      { id: 'sort', scenarios: [Q.tallOnly, Q.mixed, Q.shortFirst], par: 6 },
      { id: 'stuck', scenarios: [Q.mixed, Q.stall], par: 9 },
    ],
  },
  {
    id: 'compressor',
    machine: compressor,
    teaches: ['compare'],
    relays: ['M1', 'M2'], timers: ['T1'], counters: [],
    start: [out('COMP'), out('FAULT')],
    goals: [
      { id: 'air', scenarios: [A.steady], par: 1, introduces: ['compare'] },
      { id: 'rest', scenarios: [A.cycles, A.busy], par: 2 },
      { id: 'wire', scenarios: [A.busy, A.wire], par: 5 },
    ],
  },
];

export const levelById = (id: LevelId) => LEVELS.find((l) => l.id === id)!;
export const levelIndex = (id: LevelId) => LEVELS.findIndex((l) => l.id === id);

export const ALL_BLOCKS: BlockId[] = LEVELS.flatMap((l) => l.teaches);

/** blocks available in a level: everything taught up to and including it */
export function blocksFor(id: LevelId): Set<BlockId> {
  const i = levelIndex(id);
  return new Set(LEVELS.slice(0, i + 1).flatMap((l) => l.teaches));
}

/** which level teaches a block */
export const levelTeaching = (b: BlockId) => LEVELS.find((l) => l.teaches.includes(b))!;

export function contactKindsFor(id: LevelId): ContactKind[] {
  const b = blocksFor(id);
  const k: ContactKind[] = ['no'];
  if (b.has('nc')) k.push('nc');
  if (b.has('rise')) k.push('rise');
  if (b.has('compare')) k.push('gt', 'lt');
  return k;
}

export function coilKindsFor(id: LevelId): CoilKind[] {
  const b = blocksFor(id);
  const k: CoilKind[] = ['out'];
  if (b.has('latch')) k.push('set', 'reset');
  if (b.has('timer')) k.push('ton');
  if (b.has('offdelay')) k.push('tof');
  if (b.has('counter')) k.push('ctu');
  return k;
}

export type SignalGroup = 'analog' | 'input' | 'output' | 'relay' | 'timer' | 'counter';

/** every signal the PLC knows in a level, with its group */
export function signalsFor(l: Level): { id: SignalId; group: SignalGroup }[] {
  return [
    ...(l.machine.analog ?? []).map((a) => ({ id: a.id, group: 'analog' as const })),
    ...l.machine.inputs.map((id) => ({ id, group: 'input' as const })),
    ...l.machine.outputs.map((id) => ({ id, group: 'output' as const })),
    ...l.relays.map((id) => ({ id, group: 'relay' as const })),
    ...l.timers.map((id) => ({ id, group: 'timer' as const })),
    ...l.counters.map((id) => ({ id, group: 'counter' as const })),
  ];
}

/** failure codes per machine, for the disaster collection */
export const DISASTERS: Record<LevelId, string[]> = {
  garage: ['noMove', 'stalled', 'overTop', 'overBottom', 'both', 'wrongEnd', 'carHit'],
  tank: ['dry', 'chatter', 'overflow', 'maintRun', 'noAlarm', 'falseAlarm'],
  crossing: ['dark', 'twoLights', 'noYellow', 'notRed', 'walkOnGreen', 'pedHit', 'gaveUp', 'jam', 'nightWrong', 'noBlink'],
  packer: ['beltIdle', 'stopIgnored', 'overflow', 'halfEmpty', 'noFull', 'falseFull'],
  mixer: ['unasked', 'overflow', 'notFull', 'unmixed', 'dryRun', 'drainFill', 'stuck', 'extraBatch'],
  sump: ['flood', 'dryRun', 'twoPumps', 'sameOne', 'deadPump', 'overwhelmed'],
  sorter: ['missed', 'jam', 'idle', 'wrongBox', 'noAlarm', 'falseAlarm'],
  compressor: ['lowAir', 'overPressure', 'shortCycle', 'noFault', 'blindRun', 'falseFault'],
  starter: ['unasked', 'noStart', 'noHold', 'noStar', 'noStop', 'short', 'gapShort', 'jolt', 'stuckStar', 'overload', 'autoRestart'],
  carwash: ['noSoap', 'soapLong', 'noRinse', 'rinseLong', 'wet', 'dryLong', 'emptyBay', 'flicker'],
};

export function stars(contacts: number, par: number): 1 | 2 | 3 {
  return contacts <= par ? 3 : contacts <= par + 2 ? 2 : 1;
}
