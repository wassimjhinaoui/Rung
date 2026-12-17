// Small shared pieces.
import { Star } from 'lucide-preact';
import { t } from '../i18n';

export function StarRow({ n, max = 3, big = false }: { n: number; max?: number; big?: boolean }) {
  return (
    <span class={`star-row${big ? ' big' : ''}`} role="img" aria-label={t('ui.stars', { n, max })}>
      {Array.from({ length: max }, (_, i) => (
        <Star key={i} size={big ? 30 : 14} class={i < n ? 'got' : ''} fill={i < n ? 'currentColor' : 'none'} />
      ))}
    </span>
  );
}

export function Progress({ done, total }: { done: number; total: number }) {
  return (
    <span class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
      <span style={{ width: `${(done / total) * 100}%` }} />
    </span>
  );
}
