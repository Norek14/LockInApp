import type { IsoDate } from '../../domain/model';
import { isStartResult, muscleBalance, type MuscleBalance } from '../../domain/training';
import { weekStart } from '../../domain/week';
import type { AppServices } from '../services';

export interface WeeklyBalance {
  readonly muscles: readonly MuscleBalance[];
  /** Liczba treningów w planie. */
  readonly templateCount: number;
}

/**
 * Bilans partii w tygodniu od poniedziałku `week` (US-10.9). Liczy też trwający trening,
 * a pomija wyniki startowe, bo nie są odbytymi treningami.
 */
export async function getWeeklyBalance(
  {
    workouts,
    workoutTemplates,
    exercises,
  }: Pick<AppServices, 'workouts' | 'workoutTemplates' | 'exercises'>,
  week: IsoDate,
): Promise<WeeklyBalance> {
  const [all, templates, catalogue] = await Promise.all([
    workouts.list(),
    workoutTemplates.list(),
    exercises.list({ includeArchived: true }),
  ]);
  const inWeek = all.filter((w) => !isStartResult(w) && weekStart(w.startedAt) === week);
  const sets = (await Promise.all(inWeek.map((w) => workouts.listSets(w.id)))).flat();
  return {
    muscles: muscleBalance({ templates, sets, exercises: catalogue }),
    templateCount: templates.length,
  };
}
