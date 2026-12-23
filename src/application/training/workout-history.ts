import type { Exercise, Id, Workout, WorkoutSet } from '../../domain/model';
import { exerciseRecords, isStartResult, type ExerciseRecords } from '../../domain/training';
import type { AppServices } from '../services';

type HistoryServices = Pick<AppServices, 'workouts' | 'exercises'>;

export interface WorkoutSummary {
  readonly workout: Workout;
  readonly setCount: number;
  readonly exerciseCount: number;
}

export interface WorkoutHistory {
  readonly items: readonly WorkoutSummary[];
  /** Wszystkie zakończone treningi, także poza `limit`. */
  readonly total: number;
}

/** Zakończone treningi od najnowszego, bez wyników startowych (US-10.8). */
export async function listWorkoutHistory(
  { workouts }: Pick<HistoryServices, 'workouts'>,
  { limit }: { readonly limit: number },
): Promise<WorkoutHistory> {
  const finished = (await workouts.list()).filter(
    (w) => w.finishedAt !== undefined && !isStartResult(w),
  );
  const items = await Promise.all(
    finished.slice(0, limit).map(async (workout): Promise<WorkoutSummary> => {
      const sets = await workouts.listSets(workout.id);
      return {
        workout,
        setCount: sets.length,
        exerciseCount: new Set(sets.map((s) => s.exerciseId)).size,
      };
    }),
  );
  return { items, total: finished.length };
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
