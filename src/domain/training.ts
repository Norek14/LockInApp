import type { Exercise, Muscle, Workout, WorkoutSet, WorkoutTemplate } from './model';
import { matchesQuery } from './search';

export interface ExerciseFilter {
  readonly query?: string;
  readonly muscle?: Muscle;
}

/** Ćwiczenia pasujące do wyszukiwania i partii; kolejność bez zmian. */
export const filterExercises = <T extends Pick<Exercise, 'name' | 'muscle'>>(
  exercises: readonly T[],
  { query = '', muscle }: ExerciseFilter,
): T[] =>
  exercises.filter(
    (e) => (muscle === undefined || e.muscle === muscle) && matchesQuery(e.name, query),
  );

/**
 * Najlepsza seria z ostatniego treningu z tym ćwiczeniem: największy ciężar, przy równym —
 * więcej powtórzeń.
 */
export function lastTopSet(sets: readonly WorkoutSet[]): WorkoutSet | undefined {
  const newest = sets.reduce<WorkoutSet | undefined>(
    (latest, s) => (latest === undefined || s.createdAt >= latest.createdAt ? s : latest),
    undefined,
  );
  return sets
    .filter((s) => s.workoutId === newest?.workoutId)
    .reduce<WorkoutSet | undefined>(
      (top, s) =>
        top === undefined || s.weight > top.weight || (s.weight === top.weight && s.reps > top.reps)
          ? s
          : top,
      undefined,
    );
}

/**
 * Następny trening w kolejności planu: po ostatnio zakończonym z planu, a po ostatnim — znów
 * pierwszy. `workouts` od najnowszego.
 */
export function nextTemplate(
  templates: readonly WorkoutTemplate[],
  workouts: readonly Workout[],
): WorkoutTemplate | undefined {
  const last = workouts.find(
    (w) => w.finishedAt !== undefined && templates.some((t) => t.id === w.templateId),
  );
  const index = templates.findIndex((t) => t.id === last?.templateId);
  return templates[(index + 1) % templates.length];
}
