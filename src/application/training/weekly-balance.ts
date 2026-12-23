import { ACTIVITY_KINDS, type ActivityKind, type IsoDate } from '../../domain/model';
import { isStartResult, muscleBalance, type MuscleBalance } from '../../domain/training';
import { mondayOf, weekStart } from '../../domain/week';
import type { AppServices } from '../services';

export interface WeeklyBalance {
  readonly muscles: readonly MuscleBalance[];
  /** Liczba treningów w planie. */
  readonly templateCount: number;
  /** Koszykówka i tlen w tym tygodniu, tylko wykonane rodzaje. */
  readonly activities: readonly { readonly kind: ActivityKind; readonly minutes: number }[];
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
    activities,
  }: Pick<AppServices, 'workouts' | 'workoutTemplates' | 'exercises' | 'activities'>,
  week: IsoDate,
): Promise<WeeklyBalance> {
  const [all, templates, catalogue, allActivities] = await Promise.all([
    workouts.list(),
    workoutTemplates.list(),
    exercises.list({ includeArchived: true }),
    activities.list(),
  ]);
  const inWeek = all.filter((w) => !isStartResult(w) && weekStart(w.startedAt) === week);
  const sets = (await Promise.all(inWeek.map((w) => workouts.listSets(w.id)))).flat();
  return {
    muscles: muscleBalance({ templates, sets, exercises: catalogue }),
    templateCount: templates.length,
    activities: ACTIVITY_KINDS.map((kind) => ({
      kind,
      minutes: allActivities
        .filter((a) => a.kind === kind && mondayOf(a.date) === week)
        .reduce((sum, a) => sum + a.minutes, 0),
    })).filter((a) => a.minutes > 0),
  };
}
