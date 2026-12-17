// The first-time guide: three short steps on level 1, goal 1, that point at
// the next thing to tap. It reads the game state, so it never drifts out of
// step with what the player actually did, and it never blocks anything.
import { computed } from '@preact/signals';
import { Lightbulb } from 'lucide-preact';
import { level, levelSave, mode, result, save, updateSave } from '../state';
import { t } from '../i18n';
import { sheetRequest } from './Sheet';
import { track } from '../stats';

export const COACH_DONE = 3;

/** -1 when the guide is off, otherwise the step to show (0, 1 or 2) */
export const coachStep = computed(() => {
  const s = save.value;
  if (s.coach >= COACH_DONE) return -1;
  if (level.value.id !== 'garage' || levelSave.value.goal !== 0) return -1;
  if (mode.value !== 'edit' || result.value) return -1;
  if (sheetRequest.value?.type === 'contact') return 1;
  if (sheetRequest.value) return -1;
  const first = levelSave.value.program[0];
  const placed = first && (first.rows.some((r) => r.length) || first.series.length);
  return placed ? 2 : 0;
});

export function finishCoach() {
  track('coach', { skipped: coachStep.peek() });
  updateSave((s) => { if (s.coach < COACH_DONE) s.coach = COACH_DONE; });
}

/** the banner at the top of the ladder board */
export function CoachBanner() {
  const step = coachStep.value;
  if (step !== 0 && step !== 2) return null;
  return (
    <div class="coach" role="status">
      <Lightbulb size={20} aria-hidden="true" />
      <p>{t(`coach.step${step}`)}</p>
      <button class="coach-skip" onClick={finishCoach}>{t('coach.skip')}</button>
    </div>
  );
}

/** the line inside the contact picker */
export function CoachSheetNote() {
  if (coachStep.value !== 1) return null;
  return (
    <p class="coach coach-inline" role="status">
      <Lightbulb size={18} aria-hidden="true" />
      <span>{t('coach.step1')}</span>
    </p>
  );
}
