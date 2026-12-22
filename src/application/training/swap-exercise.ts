import type { Exercise, Id, WorkoutEntry, WorkoutSet } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import { lastTopSet } from '../../domain/training';
import type { AppServices } from '../services';
import { ENTRY_NOT_FOUND, onActive, type WorkoutServices } from './workout';

interface EntryRef {
  readonly workoutId: Id;
  readonly entryId: Id;
}

export interface Alternative {
  readonly exercise: Exercise;
  /** Najlepsza seria z ostatniego treningu z tym ćwiczeniem. */
  readonly last: WorkoutSet | undefined;
}

/**
 * Zamienniki zajętej maszyny (US-10.6): aktywne ćwiczenia z tym samym ruchem, których nie ma
 * w treningu; ostatnio używane na górze, nieużywane alfabetycznie na końcu.
 */
export async function listAlternatives(
  services: Pick<AppServices, 'workouts' | 'exercises'>,
  { workoutId, entryId }: EntryRef,
): Promise<Alternative[]> {
  const workout = await services.workouts.getById(workoutId);
  const entry = workout?.entries.find((e) => e.id === entryId);
  if (!workout || !entry) return [];
  // Wzorzec ruchu z planu — także gdy to już druga zamiana, na ćwiczenie spoza wzorca.
  const planned = await services.exercises.getById(entry.replacesExerciseId ?? entry.exerciseId);
  const used = new Set(workout.entries.map((e) => e.exerciseId));
  const candidates = (await services.exercises.list()).filter(
    (e) => e.pattern === planned?.pattern && !used.has(e.id),
  );
  const rows = await Promise.all(
    candidates.map(async (exercise): Promise<Alternative> => ({
      exercise,
      last: lastTopSet(await services.workouts.listSetsByExercise(exercise.id)),
    })),
  );
  return rows.sort((a, b) => (b.last?.createdAt ?? 0) - (a.last?.createdAt ?? 0));
}

/**
 * Zamienia ćwiczenie tylko w tym treningu; plan zostaje bez zmian. Gdy są już serie, zostają przy
 * dotychczasowym ćwiczeniu, a zamiennik przejmuje pozostałe. Zwraca pozycję z zamiennikiem.
 */
export async function swapWorkoutExercise(
  services: WorkoutServices & Pick<AppServices, 'exercises'>,
  { workoutId, entryId, exerciseId }: EntryRef & { readonly exerciseId: Id },
): Promise<Result<WorkoutEntry, DomainError>> {
  return onActive(services, workoutId, async (workout) => {
    const entry = workout.entries.find((e) => e.id === entryId);
    if (!entry) return err(ENTRY_NOT_FOUND);
    if (!(await services.exercises.getById(exerciseId))) {
      return err({ code: 'EXERCISE_NOT_FOUND', message: 'Nie znaleziono ćwiczenia' });
    }
    if (workout.entries.some((e) => e.exerciseId === exerciseId)) {
      return err({ code: 'ENTRY_DUPLICATE', message: 'To ćwiczenie już jest w treningu' });
    }

    const plannedId = entry.replacesExerciseId ?? entry.exerciseId;
    const replaces = plannedId === exerciseId ? {} : { replacesExerciseId: plannedId };
    const done = (await services.workouts.listSets(workoutId)).filter(
      (s) => s.entryId === entryId,
    ).length;
    const { target } = entry;

    const swapped: WorkoutEntry = {
      id: done === 0 ? entry.id : services.ids.next(),
      exerciseId,
      ...replaces,
      ...(target && { target: { ...target, sets: Math.max(1, target.sets - done) } }),
    };
    const kept: WorkoutEntry[] =
      done === 0 ? [] : [{ ...entry, ...(target && { target: { ...target, sets: done } }) }];
    await services.workouts.save({
      ...workout,
      entries: workout.entries.flatMap((e) => (e.id === entryId ? [...kept, swapped] : [e])),
    });
    return ok(swapped);
  });
}

/** „Zrób później”: przesuwa ćwiczenie na koniec tego treningu, razem z zapisanymi seriami. */
export async function postponeWorkoutExercise(
  services: WorkoutServices,
  { workoutId, entryId }: EntryRef,
): Promise<Result<void, DomainError>> {
  return onActive(services, workoutId, async (workout) => {
    const entry = workout.entries.find((e) => e.id === entryId);
    if (!entry) return err(ENTRY_NOT_FOUND);
    await services.workouts.save({
      ...workout,
      entries: [...workout.entries.filter((e) => e.id !== entryId), entry],
    });
    return ok(undefined);
  });
}
