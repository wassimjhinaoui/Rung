// The first-time guide: three short steps on level 1, goal 1, that point at
// the next thing to tap. It reads the game state, so it never drifts out of
// step with what the player actually did, and it never blocks anything.
import { computed, effect } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { Lightbulb } from 'lucide-preact';
import { job, level, levelSave, mode, result, sandbox, save, updateSave } from '../state';
import { t } from '../i18n';
import { sheetRequest } from './Sheet';
import { track } from '../stats';

export const COACH_DONE = 3;

/** -1 when the guide is off, otherwise the step to show (0, 1 or 2) */
export const coachStep = computed(() => {
  const s = save.value;
  if (s.coach >= COACH_DONE || sandbox.value || job.value) return -1;
  if (level.value.id !== 'garage' || levelSave.value.goal !== 0) return -1;
  if (mode.value !== 'edit' || result.value) return -1;
  if (sheetRequest.value?.type === 'contact') return 1;
  if (sheetRequest.value) return -1;
  const first = levelSave.value.program[0];
  const placed = first && (first.rows.some((r) => r.length) || first.series.length);
  return placed ? 2 : 0;
});

// report each guide step the first time it is reached in this visit, so the
// dashboard can show where new players stop
// (started after load: Coach and Sheet import each other)
let reported = -1;
setTimeout(() => effect(() => {
  const step = coachStep.value;
  if (step > reported) { reported = step; track('coach', { step }); }
}));

export function finishCoach() {
  track('coach', { skipped: coachStep.peek() });
  updateSave((s) => { if (s.coach < COACH_DONE) s.coach = COACH_DONE; });
}

/** the banner at the top of the ladder board */
export function CoachBanner() {
  const step = coachStep.value;
  // on a short screen the thing to tap can sit below the fold: bring it up
  useEffect(() => {
    if (step !== 0 && step !== 2) return;
    const id = setTimeout(() => {
      const el = document.querySelector('.coach-target');
      if (!el) return;
      const r = el.getBoundingClientRect();
      const bar = document.querySelector('.bar')?.getBoundingClientRect().top ?? innerHeight;
      // scroll just enough to clear the pinned action bar, keeping the goal in sight
      const limit = step === 2 ? innerHeight : Math.min(innerHeight, bar);
      if (r.bottom > limit) scrollBy({ top: r.bottom - limit + 24, behavior: 'smooth' });
      else if (r.top < 0) scrollBy({ top: r.top - 24, behavior: 'smooth' });
    }, 400);
    return () => clearTimeout(id);
  }, [step]);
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
