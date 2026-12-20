import type { IsoDate } from '../../domain/model';
import { weekEnd } from '../../domain/week';

const parts = (date: IsoDate) => {
  const d = new Date(`${date}T00:00:00Z`);
  return {
    day: d.getUTCDate(),
    month:
      d
        .toLocaleDateString('pl', { month: 'long', day: 'numeric', timeZone: 'UTC' })
        .split(' ')[1] ?? '',
    year: d.getUTCFullYear(),
  };
};

/**
 * Zakres tygodnia po polsku: „21–27 grudnia 2026”, „28 grudnia – 3 stycznia 2027”,
 * „29 grudnia 2025 – 4 stycznia 2026”.
 */
export function formatWeekRange(start: IsoDate): string {
  const from = parts(start);
  const to = parts(weekEnd(start));
  if (from.year !== to.year) {
    return `${String(from.day)} ${from.month} ${String(from.year)} – ${String(to.day)} ${to.month} ${String(to.year)}`;
  }
  if (from.month !== to.month) {
    return `${String(from.day)} ${from.month} – ${String(to.day)} ${to.month} ${String(to.year)}`;
  }
  return `${String(from.day)}–${String(to.day)} ${to.month} ${String(to.year)}`;
}
