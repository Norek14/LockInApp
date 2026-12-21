import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import type { IsoDate } from '../../domain/model';
import { addWeeks } from '../../domain/week';
import { formatWeekRange } from './format';

interface WeekNavProps {
  readonly week: IsoDate;
  readonly current: IsoDate;
  readonly onChange: (week: IsoDate) => void;
}

/** Poprzedni/następny tydzień z zakresem dat i powrotem do bieżącego (plan, zakupy). */
export function WeekNav({ week, current, onChange }: WeekNavProps) {
  const goTo = onChange;
  return (
    <nav aria-label="Tydzień" className="flex items-center gap-2">
      <button
        type="button"
        aria-label="Poprzedni tydzień"
        onClick={() => {
          goTo(addWeeks(week, -1));
        }}
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-emerald-700 active:bg-neutral-200 dark:text-emerald-400 dark:active:bg-neutral-800"
      >
        <ChevronLeft aria-hidden="true" className="size-6" />
      </button>
      <div className="flex flex-1 flex-col items-center text-center">
        <p aria-live="polite" className="font-semibold">
          {formatWeekRange(week)}
        </p>
        {week === current ? (
          <p className="text-xs text-emerald-700 dark:text-emerald-400">Ten tydzień</p>
        ) : (
          <button
            type="button"
            onClick={() => {
              goTo(current);
            }}
            className="flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400"
          >
            <CalendarDays aria-hidden="true" className="size-3.5" />
            Wróć do bieżącego tygodnia
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label="Następny tydzień"
        onClick={() => {
          goTo(addWeeks(week, 1));
        }}
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-emerald-700 active:bg-neutral-200 dark:text-emerald-400 dark:active:bg-neutral-800"
      >
        <ChevronRight aria-hidden="true" className="size-6" />
      </button>
    </nav>
  );
}
