import type { Activity, Exercise, Id, Workout, WorkoutSet } from '../../domain/model';
import { exerciseRecords, isStartResult, type ExerciseRecords } from '../../domain/training';
import { calendarDate } from '../../domain/week';
import type { AppServices } from '../services';

type HistoryServices = Pick<AppServices, 'workouts' | 'exercises'>;

export interface WorkoutSummary {
  readonly type: 'workout';
  readonly workout: Workout;
  readonly setCount: number;
  readonly exerciseCount: number;
}

export interface ActivitySummary {
  readonly type: 'activity';
  readonly activity: Activity;
}

export interface TrainingHistory {
  readonly items: readonly (WorkoutSummary | ActivitySummary)[];
  /** Wszystkie wpisy, także poza `limit`. */
  readonly total: number;
}

/**
 * Zakończone treningi (bez wyników startowych, US-10.8) i aktywności (US-10.13) od najnowszego
 * dnia; w tym samym dniu najpierw treningi.
 */
export async function listTrainingHistory(
  { workouts, activities }: Pick<AppServices, 'workouts' | 'activities'>,
  { limit }: { readonly limit: number },
): Promise<TrainingHistory> {
  const [allWorkouts, allActivities] = await Promise.all([workouts.list(), activities.list()]);
  const entries = [
    ...allWorkouts
      .filter((w) => w.finishedAt !== undefined && !isStartResult(w))
      .map((workout) => ({ date: calendarDate(workout.startedAt), workout })),
    ...allActivities.map((activity) => ({ date: activity.date, activity })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const items = await Promise.all(
    entries.slice(0, limit).map(async (entry): Promise<WorkoutSummary | ActivitySummary> => {
      if ('activity' in entry) return { type: 'activity', activity: entry.activity };
      const sets = await workouts.listSets(entry.workout.id);
      return {
        type: 'workout',
        workout: entry.workout,
        setCount: sets.length,
        exerciseCount: new Set(sets.map((s) => s.exerciseId)).size,
      };
    }),
  );
  return { items, total: entries.length };
}

export interface WorkoutDetails {
  readonly workout: Workout;
  /** Ćwiczenia z co najmniej jedną serią, w kolejności treningu. */
  readonly groups: readonly {
    readonly entryId: Id;
    readonly exercise: Exercise | undefined;
    readonly sets: readonly WorkoutSet[];
  }[];
}

export async function getWorkoutDetails(
  { workouts, exercises }: HistoryServices,
  workoutId: Id,
): Promise<WorkoutDetails | undefined> {
  const workout = await workouts.getById(workoutId);
  if (workout?.finishedAt === undefined) return undefined;
  const sets = await workouts.listSets(workoutId);
  const groups = await Promise.all(
    workout.entries.map(async ({ id, exerciseId }) => ({
      entryId: id,
      exercise: await exercises.getById(exerciseId),
      sets: sets.filter((s) => s.entryId === id),
    })),
  );
  return { workout, groups: groups.filter((g) => g.sets.length > 0) };
}

export interface ExerciseSession {
  readonly workout: Workout;
  readonly sets: readonly WorkoutSet[];
}

export interface ExerciseHistory {
  /** Od najnowszego treningu, razem z wynikiem startowym. */
  readonly sessions: readonly ExerciseSession[];
  readonly records: ExerciseRecords | undefined;
}

/** Serie i rekordy ćwiczenia z zakończonych treningów (US-10.8). */
export async function getExerciseHistory(
  { workouts }: Pick<HistoryServices, 'workouts'>,
  exerciseId: Id,
): Promise<ExerciseHistory> {
  const [all, sets] = await Promise.all([workouts.list(), workouts.listSetsByExercise(exerciseId)]);
  const sessions = all
    .filter((w) => w.finishedAt !== undefined)
    .map((workout) => ({ workout, sets: sets.filter((s) => s.workoutId === workout.id) }))
    .filter((s) => s.sets.length > 0);
  const finished = new Set(sessions.map((s) => s.workout.id));
  return { sessions, records: exerciseRecords(sets.filter((s) => finished.has(s.workoutId))) };
}
