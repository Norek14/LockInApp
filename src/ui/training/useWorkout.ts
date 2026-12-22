import { useLiveQuery } from 'dexie-react-hooks';
import type { Exercise, Id, Workout, WorkoutSet, WorkoutTemplate } from '../../domain/model';
import { lastTopSet, nextTemplate } from '../../domain/training';
import { useServices } from '../services/services-context';

export interface ActiveWorkoutData {
  readonly workout: Workout;
  readonly sets: readonly WorkoutSet[];
  /** Cały katalog, także zarchiwizowane (mogą być w trwającym treningu). */
  readonly exercises: readonly Exercise[];
  /** Najlepsza seria z poprzedniego treningu, po id ćwiczenia. */
  readonly previous: ReadonlyMap<Id, WorkoutSet>;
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
    const previous = new Map<Id, WorkoutSet>();
    await Promise.all(
      workout.entries.map(async ({ exerciseId }) => {
        const all = await workouts.listSetsByExercise(exerciseId);
        const top = lastTopSet(all.filter((s) => s.workoutId !== workout.id));
        if (top) previous.set(exerciseId, top);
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
