import {
  MUSCLES,
  type Exercise,
  type ExerciseTarget,
  type Id,
  type Muscle,
  type Workout,
  type WorkoutSet,
  type WorkoutTemplate,
} from './model';
import { matchesQuery } from './search';

export interface ExerciseFilter {
  readonly query?: string;
  readonly muscle?: Muscle;
}

/** Nazwa treningu, w którym trzymamy wynik podany przy dodawaniu ćwiczenia (US-10.3). */
export const START_WORKOUT_NAME = 'Wynik startowy';

/** Wynik podany z pamięci: liczy się do rekordów, ale nie jest odbytym treningiem. */
export const isStartResult = (workout: Workout): boolean =>
  workout.templateId === undefined && workout.name === START_WORKOUT_NAME;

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

export interface ExerciseRecords {
  /** Największy ciężar, a przy nim najwięcej powtórzeń. */
  readonly heaviest: WorkoutSet;
  /** Najlepsza seria przy każdym ciężarze, od najcięższego. */
  readonly bestByWeight: readonly WorkoutSet[];
}

/** Rekordy z serii w kolejności zapisu; powtórzony wynik nie zmienia daty rekordu (US-10.8). */
export function exerciseRecords(sets: readonly WorkoutSet[]): ExerciseRecords | undefined {
  const best = new Map<number, WorkoutSet>();
  for (const set of sets) {
    const current = best.get(set.weight);
    if (!current || set.reps > current.reps) best.set(set.weight, set);
  }
  const bestByWeight = [...best.values()].sort((a, b) => b.weight - a.weight);
  const [heaviest] = bestByWeight;
  return heaviest && { heaviest, bestByWeight };
}

export interface MuscleBalance {
  readonly muscle: Muscle;
  /** Serie w planie, gdy każdy trening robimy raz. */
  readonly planned: number;
  readonly done: number;
}

/**
 * Serie na partię, zaplanowane i wykonane, dla wszystkich partii (US-10.9). Wykonane liczymy
 * po faktycznym ćwiczeniu, więc zamiennik trafia do swojej partii.
 */
export function muscleBalance({
  templates,
  sets,
  exercises,
}: {
  readonly templates: readonly WorkoutTemplate[];
  readonly sets: readonly WorkoutSet[];
  readonly exercises: readonly Exercise[];
}): MuscleBalance[] {
  const muscleOf = new Map<Id, Muscle>(exercises.map((e) => [e.id, e.muscle]));
  const planned = templates.flatMap((t) => t.exercises);
  return MUSCLES.map((muscle) => ({
    muscle,
    planned: planned
      .filter((e) => muscleOf.get(e.exerciseId) === muscle)
      .reduce((sum, e) => sum + e.target.sets, 0),
    done: sets.filter((s) => muscleOf.get(s.exerciseId) === muscle).length,
  }));
}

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
 * rozgrzewka nie przeszkadza. Przy masie własnego ciała (0) i przy blokadzie (`holdWeight`,
 * US-10.12) ciężaru nie dokładamy.
 */
export function suggestSet(
  lastSets: readonly WorkoutSet[],
  target: ExerciseTarget,
  { weightStep, holdWeight }: Pick<Exercise, 'weightStep' | 'holdWeight'>,
): SetSuggestion | undefined {
  const top = topSet(lastSets);
  if (!top) return undefined;
  const working = lastSets.filter((s) => s.weight === top.weight);
  const complete = working.filter((s) => s.reps >= target.repMax).length >= target.sets;
  if (complete && top.weight > 0 && !holdWeight) {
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
