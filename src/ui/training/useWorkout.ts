import { useLiveQuery } from 'dexie-react-hooks';
import type { Exercise, Id, Workout, WorkoutSet, WorkoutTemplate } from '../../domain/model';
import { lastWorkoutSets, nextTemplate } from '../../domain/training';
import { useServices } from '../services/services-context';

export interface ActiveWorkoutData {
  readonly workout: Workout;
  readonly sets: readonly WorkoutSet[];
  /** Cały katalog, także zarchiwizowane (mogą być w trwającym treningu). */
  readonly exercises: readonly Exercise[];
  /** Serie z poprzedniego treningu z ćwiczeniem, po id ćwiczenia. */
  readonly previous: ReadonlyMap<Id, readonly WorkoutSet[]>;
}

export type WorkoutData =
  | { readonly active: ActiveWorkoutData }
  | {
      readonly active: undefined;
      readonly templates: readonly WorkoutTemplate[];
      /** Następny w kolejności planu. */
      readonly next: WorkoutTemplate | undefined;
    };

/** Trening w toku albo wybór treningu; `undefined` = wczytuję. */
export function useWorkout(): WorkoutData | undefined {
  const { workouts, workoutTemplates, exercises } = useServices();
  return useLiveQuery(async (): Promise<WorkoutData> => {
    const workout = await workouts.getActive();
    if (!workout) {
      const [templates, history] = await Promise.all([workoutTemplates.list(), workouts.list()]);
      return { active: undefined, templates, next: nextTemplate(templates, history) };
    }
    const previous = new Map<Id, readonly WorkoutSet[]>();
    await Promise.all(
      workout.entries.map(async ({ exerciseId }) => {
        const all = await workouts.listSetsByExercise(exerciseId);
        previous.set(exerciseId, lastWorkoutSets(all.filter((s) => s.workoutId !== workout.id)));
      }),
    );
    return {
      active: {
        workout,
        previous,
        sets: await workouts.listSets(workout.id),
        exercises: await exercises.list({ includeArchived: true }),
      },
    };
  }, [workouts, workoutTemplates, exercises]);
}
