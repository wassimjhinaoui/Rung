// The garage door level: goals shown one at a time. Each goal re-runs
// the tests of the goals before it, so earlier fixes must keep working.
import type { Fail, Scenario } from './garage';
import type { SignalId } from './ladder';

export interface SignalInfo {
  name: string;
  /** fits under a contact symbol on the ladder */
  short: string;
  /** what the contact means, in plain words */
  on: string;
  off: string;
}

export const SIGNALS: Record<SignalId, SignalInfo> = {
  BTN: { name: 'Remote', short: 'Remote', on: 'the remote button is pressed', off: 'the remote button is not pressed' },
  TOP: { name: 'Top switch', short: 'Top', on: 'the door is fully open', off: 'the door is not fully open' },
  BOT: { name: 'Bottom switch', short: 'Bottom', on: 'the door is fully closed', off: 'the door is not fully closed' },
  CAR: { name: 'Car eye', short: 'Car eye', on: 'something is under the door', off: 'nothing is under the door' },
  UP: { name: 'Motor up', short: 'Motor ▲', on: 'the motor is lifting', off: 'the motor is not lifting' },
  DOWN: { name: 'Motor down', short: 'Motor ▼', on: 'the motor is lowering', off: 'the motor is not lowering' },
};

const S = {
  open: {
    id: 'open', title: 'Door is closed. The owner presses the remote once.',
    start: { pos: 0, car: 'none' }, presses: [0.4], duration: 4.2, end: 'open',
  },
  close: {
    id: 'close', title: 'Door is open. The owner presses the remote once.',
    start: { pos: 1, car: 'none' }, presses: [0.4], duration: 4.2, end: 'closed',
  },
  roundTrip: {
    id: 'roundTrip', title: 'Open it, wait, then close it again.',
    start: { pos: 0, car: 'none' }, presses: [0.4, 3.8], duration: 7.4, end: 'closed',
  },
  midOpen: {
    id: 'midOpen', title: 'Someone presses the remote again while it opens.',
    start: { pos: 0, car: 'none' }, presses: [0.4, 1.4], duration: 7, end: 'limit',
  },
  midClose: {
    id: 'midClose', title: 'Someone presses the remote again while it closes.',
    start: { pos: 1, car: 'none' }, presses: [0.4, 1.4], duration: 7, end: 'limit',
  },
  held: {
    id: 'held', title: 'A kid holds the remote button down for four seconds.',
    start: { pos: 0, car: 'none' }, presses: [], hold: [0.4, 4.4], duration: 8, end: 'limit',
  },
  carParked: {
    id: 'carParked', title: 'The car is parked under the door. Someone presses the remote.',
    start: { pos: 1, car: 'parked' }, presses: [0.4], duration: 3.5, end: 'open',
  },
  carPullsIn: {
    id: 'carPullsIn', title: 'The door starts closing as the car pulls in. It backs out, then someone presses again.',
    start: { pos: 1, car: 'none' }, presses: [0.3, 5], car: { arrive: 0.1, leave: 3.6 },
    duration: 8.5, end: 'limit',
  },
} satisfies Record<string, Scenario>;

export interface Goal {
  title: string;
  text: string;
  scenarios: Scenario[];
  /** fewest contacts we know of; used for stars */
  par: number;
}

export const GOALS: Goal[] = [
  {
    title: 'Open up',
    text: 'Press the remote: the door opens and stops at the top.',
    scenarios: [S.open],
    par: 3,
  },
  {
    title: 'Close it',
    text: 'Press again when it is open: the door closes and stops at the bottom. Never run the motor both ways at once.',
    scenarios: [S.open, S.close, S.roundTrip],
    par: 8,
  },
  {
    title: 'Pressed too much',
    text: 'People press the remote mid-way, or hold it down. Nothing may jam or break.',
    scenarios: [S.open, S.close, S.midOpen, S.midClose, S.held],
    par: 8,
  },
  {
    title: 'Mind the car',
    text: 'Never close the door on the car.',
    scenarios: [S.open, S.close, S.midOpen, S.midClose, S.carParked, S.carPullsIn],
    par: 9,
  },
];

export const FAILS: Record<Fail, { headline: string; hint: string }> = {
  both: {
    headline: 'The motor got told to go up and down at once. It is smoking.',
    hint: 'Put a normally closed contact of the other motor in each motor rung. Then only one can run.',
  },
  overTop: {
    headline: 'The motor kept pulling after the door reached the top. Something snapped.',
    hint: 'Add the top switch as a normally closed contact to the Motor up rung, so reaching the top cuts the motor.',
  },
  overBottom: {
    headline: 'The motor kept pushing after the door hit the floor. The panels buckled.',
    hint: 'Add the bottom switch as a normally closed contact to the Motor down rung.',
  },
  carHit: {
    headline: 'The door came down on the car roof.',
    hint: 'The car eye is on while something is under the door. Use it as a normally closed contact in the Motor down rung.',
  },
  noMove: {
    headline: 'The remote was pressed. Nothing moved.',
    hint: 'Start with a Remote contact in the motor rung. Rungs light up green when power gets through.',
  },
  stalled: {
    headline: 'The door stopped part way.',
    hint: 'The remote is only pressed for a moment. Add a contact of the motor itself on a parallel branch, so the motor keeps itself running.',
  },
  wrongEnd: {
    headline: 'The door ended up at the wrong end.',
    hint: 'Check which way each press sends the door. The top and bottom switches tell you where it is now.',
  },
};

export function stars(contacts: number, par: number): 1 | 2 | 3 {
  return contacts <= par ? 3 : contacts <= par + 2 ? 2 : 1;
}
