// Each failure's hint as the piece of ladder that fixes it. Only the rungs
// that matter are listed; "_" stands for whatever the player already has
// there, and `mark` names the parts to add ("!TOP", "coil:set"). Taken from
// the reference solutions in sim.test.ts.
export interface Fix { rungs: string[]; mark: string[] }

export const FIXES: Record<string, Fix> = {
  'garage:noMove': { rungs: ['UP = BTN'], mark: ['BTN'] },
  'garage:stalled': { rungs: ['UP = (BTN | UP)'], mark: ['UP'] },
  'garage:overTop': { rungs: ['UP = _ & !TOP'], mark: ['!TOP'] },
  'garage:overBottom': { rungs: ['DOWN = _ & !BOT'], mark: ['!BOT'] },
  'garage:both': { rungs: ['UP = _ & !DOWN', 'DOWN = _ & !UP'], mark: ['!DOWN', '!UP'] },
  'garage:wrongEnd': { rungs: ['UP = (BTN & BOT | _)', 'DOWN = (BTN & TOP | _)'], mark: ['BOT', 'TOP'] },
  'garage:carHit': { rungs: ['DOWN = _ & !CAR'], mark: ['!CAR'] },

  'tank:dry': { rungs: ['S PUMP = LO'], mark: ['LO'] },
  'tank:chatter': { rungs: ['S PUMP = LO', 'R PUMP = HI'], mark: ['coil:set', 'coil:reset'] },
  'tank:overflow': { rungs: ['R PUMP = HI'], mark: ['HI'] },
  'tank:maintRun': { rungs: ['S PUMP = _ & !MAINT', 'R PUMP = (_ | MAINT)'], mark: ['!MAINT', 'MAINT'] },
  'tank:noAlarm': { rungs: ['ALARM = LO & MAINT'], mark: ['LO', 'MAINT'] },
  'tank:falseAlarm': { rungs: ['ALARM = LO & MAINT'], mark: ['LO', 'MAINT'] },

  'crossing:dark': { rungs: ['GREEN = !M1'], mark: ['!M1'] },
  'crossing:twoLights': { rungs: ['GREEN = !M1', 'YELLOW = M1 & !T1', 'RED = T1'], mark: ['!M1', '!T1', 'T1'] },
  'crossing:noYellow': { rungs: ['S M1 = BTN', 'TON T1 2 = M1', 'YELLOW = M1 & !T1'], mark: ['coil:set', 'coil:ton', '!T1'] },
  'crossing:notRed': { rungs: ['RED = T1'], mark: ['T1'] },
  'crossing:walkOnGreen': { rungs: ['WALK = RED'], mark: ['RED'] },
  'crossing:pedHit': { rungs: ['TON T2 5 = T1'], mark: ['coil:ton'] },
  'crossing:gaveUp': { rungs: ['WALK = T1', 'TON T2 5 = T1'], mark: ['coil:out', 'coil:ton'] },
  'crossing:jam': { rungs: ['R M1 = T2'], mark: ['coil:reset'] },
  'crossing:nightWrong': { rungs: ['GREEN = _ & !NIGHT'], mark: ['!NIGHT'] },
  'crossing:noBlink': { rungs: ['TON T3 0.5 = NIGHT & !T4', 'TON T4 0.5 = T3', 'YELLOW = (_ | NIGHT & T3)'], mark: ['!T4', 'T3'] },

  'packer:beltIdle': { rungs: ['BELT = (START | BELT)'], mark: ['BELT'] },
  'packer:stopIgnored': { rungs: ['BELT = _ & !STOP'], mark: ['!STOP'] },
  'packer:overflow': { rungs: ['CTU C1 3 = EYE', 'BELT = _ & !C1'], mark: ['coil:ctu', '!C1'] },
  'packer:halfEmpty': { rungs: ['BELT = _ & !C1'], mark: ['!C1'] },
  'packer:noFull': { rungs: ['FULL = C1'], mark: ['C1'] },
  'packer:falseFull': { rungs: ['FULL = C1'], mark: ['C1'] },

  'starter:unasked': { rungs: ['KM = (START | KM) & !STOP'], mark: ['START'] },
  'starter:noStart': { rungs: ['KM = (START | KM)', 'KY = KM'], mark: ['START', 'KM'] },
  'starter:noHold': { rungs: ['KM = (START | KM)'], mark: ['KM'] },
  'starter:noStar': { rungs: ['KY = KM'], mark: ['KM'] },
  'starter:noStop': { rungs: ['KM = (START | KM) & !STOP'], mark: ['!STOP'] },
  'starter:short': { rungs: ['TON T1 3 = KM', 'KY = KM & !T1', 'KD = T1'], mark: ['!T1', 'T1'] },
  'starter:gapShort': { rungs: ['TON T2 0.5 = T1', 'KD = T2'], mark: ['coil:ton', 'T2'] },
  'starter:jolt': { rungs: ['TON T1 3 = KM', 'KD = T1'], mark: ['coil:ton', 'T1'] },
  'starter:stuckStar': { rungs: ['TON T1 3 = KM', 'KY = KM & !T1', 'KD = T1'], mark: ['!T1', 'T1'] },
  'starter:overload': { rungs: ['KM = (START | KM) & !STOP & !OL'], mark: ['!OL'] },
  'starter:autoRestart': { rungs: ['KM = (START | KM) & !STOP & !OL'], mark: ['KM', '!OL'] },
  'mixer:unasked': { rungs: ['S M1 = START', 'FILL = M1'], mark: ['START'] },
  'mixer:overflow': { rungs: ['S M1 = START', 'R M1 = HI'], mark: ['coil:reset', 'HI'] },
  'mixer:notFull': { rungs: ['S M1 = START', 'R M1 = HI', 'FILL = M1'], mark: ['coil:set', 'coil:out'] },
  'mixer:unmixed': { rungs: ['S M2 = M1 & HI', 'TON T1 3 = M2', 'S M3 = T1'], mark: ['coil:set', 'coil:ton', 'T1'] },
  'mixer:dryRun': { rungs: ['S M2 = M1 & HI', 'R M2 = M3'], mark: ['HI', 'coil:reset'] },
  'mixer:drainFill': { rungs: ['S M1 = START & !LO'], mark: ['!LO'] },
  'mixer:stuck': { rungs: ['S M3 = T1', 'R M3 = !LO', 'DRAIN = M3'], mark: ['T1', '!LO'] },
  'mixer:extraBatch': { rungs: ['CTU C1 3 = M3', 'S M1 = (_ | M3 & !C1) & !LO'], mark: ['coil:ctu', '!C1'] },

  'carwash:noSoap': { rungs: ['S M1 = BTN', 'TON T1 3 = M1', 'SOAP = M1 & !T1'], mark: ['coil:set', 'coil:ton', '!T1'] },
  'carwash:soapLong': { rungs: ['SOAP = M1 & !T1'], mark: ['!T1'] },
  'carwash:noRinse': { rungs: ['TON T2 3 = T1', 'RINSE = T1 & !T2'], mark: ['coil:ton', 'T1', '!T2'] },
  'carwash:rinseLong': { rungs: ['RINSE = T1 & !T2'], mark: ['T1', '!T2'] },
  'carwash:wet': { rungs: ['TON T3 4 = T2', 'DRY = T2 & !T3', 'R M1 = T3'], mark: ['coil:ton', '!T3', 'T3'] },
  'carwash:dryLong': { rungs: ['DRY = T2 & !T3'], mark: ['T2', '!T3'] },
  'carwash:emptyBay': { rungs: ['S M1 = BTN & CAR', 'R M1 = (_ | !CAR)'], mark: ['CAR', '!CAR'] },
  'carwash:flicker': { rungs: ['TOF T4 0.5 = CAR', 'R M1 = (_ | !T4)'], mark: ['coil:tof', '!T4'] },
};

