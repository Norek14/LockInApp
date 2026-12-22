import type {
  Exercise,
  ExerciseTarget,
  Muscle,
  Workout,
  WorkoutSet,
  WorkoutTemplate,
} from './model';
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

/** Serie z najnowszego treningu, w kolejności z `sets`. */
export function lastWorkoutSets(sets: readonly WorkoutSet[]): WorkoutSet[] {
  const newest = sets.reduce<WorkoutSet | undefined>(
    (latest, s) => (latest === undefined || s.createdAt >= latest.createdAt ? s : latest),
    undefined,
  );
  return sets.filter((s) => s.workoutId === newest?.workoutId);
}

/** Najcięższa seria, przy równym ciężarze — z większą liczbą powtórzeń. */
const topSet = (sets: readonly WorkoutSet[]): WorkoutSet | undefined =>
  sets.reduce<WorkoutSet | undefined>(
    (top, s) =>
      top === undefined || s.weight > top.weight || (s.weight === top.weight && s.reps > top.reps)
        ? s
        : top,
    undefined,
  );

/** Najlepsza seria z ostatniego treningu z tym ćwiczeniem. */
export const lastTopSet = (sets: readonly WorkoutSet[]): WorkoutSet | undefined =>
  topSet(lastWorkoutSets(sets));

export interface SetSuggestion {
  /** Gramy. */
  readonly weight: number;
  readonly reps: number;
  /** Czas dołożyć: ostatnio wszystkie serie były na górze zakresu. */
  readonly increase: boolean;
}

/**
 * Podwójna progresja (US-10.7): najpierw powtórzenia do góry zakresu we wszystkich seriach,
 * potem większy ciężar od dołu zakresu. Liczą się serie z największym ciężarem, więc
 * rozgrzewka nie przeszkadza. Przy masie własnego ciała (0) ciężaru nie dokładamy.
 */
export function suggestSet(
  lastSets: readonly WorkoutSet[],
  target: ExerciseTarget,
  weightStep: number,
): SetSuggestion | undefined {
  const top = topSet(lastSets);
  if (!top) return undefined;
  const working = lastSets.filter((s) => s.weight === top.weight);
  const complete = working.filter((s) => s.reps >= target.repMax).length >= target.sets;
  if (complete && top.weight > 0) {
    return { weight: top.weight + weightStep, reps: target.repMin, increase: true };
  }
  const firstReps = working[0]?.reps ?? target.repMin;
  return {
    weight: top.weight,
    reps: Math.min(target.repMax, Math.max(target.repMin, firstReps)),
    increase: false,
  };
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
