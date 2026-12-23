import type { Id, Workout, WorkoutEntry, WorkoutSet } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';
import { MAX_REPS, MAX_WEIGHT } from './exercise-form';

export type WorkoutServices = Pick<AppServices, 'workouts' | 'unitOfWork' | 'ids' | 'clock'>;

export const FREE_WORKOUT_NAME = 'Trening bez planu';

const NOT_ACTIVE: DomainError = {
  code: 'WORKOUT_NOT_ACTIVE',
  message: 'Ten trening jest już zakończony',
};
export const WORKOUT_NOT_FOUND: DomainError = {
  code: 'WORKOUT_NOT_FOUND',
  message: 'Nie znaleziono treningu',
};
const SET_NOT_FOUND: DomainError = { code: 'SET_NOT_FOUND', message: 'Nie znaleziono serii' };
export const ENTRY_NOT_FOUND: DomainError = {
  code: 'ENTRY_NOT_FOUND',
  message: 'Tego ćwiczenia nie ma w treningu',
};

/** Wykonuje `work` na trwającym treningu; zakończony zostaje bez zmian. */
export function onActive<T>(
  services: WorkoutServices,
  workoutId: Id,
  work: (workout: Workout) => Promise<Result<T, DomainError>>,
): Promise<Result<T, DomainError>> {
  return services.unitOfWork.run(async () => {
    const workout = await services.workouts.getById(workoutId);
    if (!workout || workout.finishedAt !== undefined) return err(NOT_ACTIVE);
    return work(workout);
  });
}

/** Zaczyna trening z planu (migawka ćwiczeń i celów) albo pusty (US-10.5). */
export async function startWorkout(
  services: WorkoutServices & Pick<AppServices, 'workoutTemplates'>,
  { templateId }: { readonly templateId?: Id },
): Promise<Result<Workout, DomainError>> {
  const { workouts, workoutTemplates, unitOfWork, ids, clock } = services;
  return unitOfWork.run(async () => {
    if (await workouts.getActive()) {
      return err({ code: 'WORKOUT_ACTIVE', message: 'Najpierw zakończ trwający trening' });
    }
    const template =
      templateId === undefined ? undefined : await workoutTemplates.getById(templateId);
    if (templateId !== undefined && !template) {
      return err({ code: 'TEMPLATE_NOT_FOUND', message: 'Nie znaleziono treningu w planie' });
    }
    const workout: Workout = {
      id: ids.next(),
      ...(template && { templateId: template.id }),
      name: template?.name ?? FREE_WORKOUT_NAME,
      startedAt: clock.now(),
      entries: (template?.exercises ?? []).map(({ exerciseId, target }) => ({
        id: ids.next(),
        exerciseId,
        target,
      })),
    };
    await workouts.save(workout);
    return ok(workout);
  });
}

export interface SetValues {
  /** Gramy. */
  readonly weight: number;
  readonly reps: number;
}

function validateSet({ weight, reps }: SetValues): DomainError | undefined {
  if (!Number.isInteger(weight) || weight < 0 || weight > MAX_WEIGHT) {
    return { code: 'SET_INVALID', message: 'Ciężar musi być od 0 do 500 kg' };
  }
  if (!Number.isInteger(reps) || reps < 1 || reps > MAX_REPS) {
    return {
      code: 'SET_INVALID',
      message: `Powtórzenia muszą być od 1 do ${String(MAX_REPS)}`,
    };
  }
  return undefined;
}

export async function addSet(
  services: WorkoutServices,
  {
    workoutId,
    entryId,
    weight,
    reps,
  }: SetValues & { readonly workoutId: Id; readonly entryId: Id },
): Promise<Result<WorkoutSet, DomainError>> {
  const invalid = validateSet({ weight, reps });
  if (invalid) return err(invalid);
  return onActive(services, workoutId, async (workout) => {
    const entry = workout.entries.find((e) => e.id === entryId);
    if (!entry) return err(ENTRY_NOT_FOUND);
    const set: WorkoutSet = {
      id: services.ids.next(),
      workoutId,
      entryId,
      exerciseId: entry.exerciseId,
      weight,
      reps,
      createdAt: services.clock.now(),
    };
    await services.workouts.saveSet(set);
    return ok(set);
  });
}

export interface SetRef {
  readonly workoutId: Id;
  readonly setId: Id;
}

/** Poprawia serię, także w zakończonym treningu (US-10.8). */
export async function updateSet(
  services: WorkoutServices,
  { workoutId, setId, weight, reps }: SetValues & SetRef,
): Promise<Result<WorkoutSet, DomainError>> {
  const invalid = validateSet({ weight, reps });
  if (invalid) return err(invalid);
  return services.unitOfWork.run(async () => {
    const set = (await services.workouts.listSets(workoutId)).find((s) => s.id === setId);
    if (!set) return err(SET_NOT_FOUND);
    const updated: WorkoutSet = { ...set, weight, reps };
    await services.workouts.saveSet(updated);
    return ok(updated);
  });
}

/** Usuwa serię; zakończony trening musi zachować co najmniej jedną. */
export async function deleteSet(
  services: WorkoutServices,
  { workoutId, setId }: SetRef,
): Promise<Result<void, DomainError>> {
  return services.unitOfWork.run(async () => {
    const workout = await services.workouts.getById(workoutId);
    if (!workout) return err(WORKOUT_NOT_FOUND);
    const sets = await services.workouts.listSets(workoutId);
    if (!sets.some((s) => s.id === setId)) return err(SET_NOT_FOUND);
    if (workout.finishedAt !== undefined && sets.length === 1) {
      return err({ code: 'WORKOUT_EMPTY', message: 'To jedyna seria — usuń cały trening' });
    }
    await services.workouts.deleteSet(setId);
    return ok(undefined);
  });
}

/** Dokłada na koniec trwającego treningu ćwiczenie spoza planu. */
export async function addWorkoutExercise(
  services: WorkoutServices & Pick<AppServices, 'exercises'>,
  { workoutId, exerciseId }: { readonly workoutId: Id; readonly exerciseId: Id },
): Promise<Result<WorkoutEntry, DomainError>> {
  return onActive(services, workoutId, async (workout) => {
    if (!(await services.exercises.getById(exerciseId))) {
      return err({ code: 'EXERCISE_NOT_FOUND', message: 'Nie znaleziono ćwiczenia' });
    }
    if (workout.entries.some((e) => e.exerciseId === exerciseId)) {
      return err({ code: 'ENTRY_DUPLICATE', message: 'To ćwiczenie już jest w treningu' });
    }
    const entry: WorkoutEntry = { id: services.ids.next(), exerciseId };
    await services.workouts.save({ ...workout, entries: [...workout.entries, entry] });
    return ok(entry);
  });
}

/** Zdejmuje z trwającego treningu ćwiczenie bez zapisanych serii. */
export async function removeWorkoutExercise(
  services: WorkoutServices,
  { workoutId, entryId }: { readonly workoutId: Id; readonly entryId: Id },
): Promise<Result<void, DomainError>> {
  return onActive(services, workoutId, async (workout) => {
    if (!workout.entries.some((e) => e.id === entryId)) return err(ENTRY_NOT_FOUND);
    const sets = await services.workouts.listSets(workoutId);
    if (sets.some((s) => s.entryId === entryId)) {
      return err({ code: 'ENTRY_HAS_SETS', message: 'Najpierw usuń serie tego ćwiczenia' });
    }
    await services.workouts.save({
      ...workout,
      entries: workout.entries.filter((e) => e.id !== entryId),
    });
    return ok(undefined);
  });
}

export async function finishWorkout(
  services: WorkoutServices,
  { workoutId }: { readonly workoutId: Id },
): Promise<Result<Workout, DomainError>> {
  return onActive(services, workoutId, async (workout) => {
    if ((await services.workouts.listSets(workoutId)).length === 0) {
      return err({ code: 'WORKOUT_EMPTY', message: 'Zapisz serię albo porzuć trening' });
    }
    const finished: Workout = { ...workout, finishedAt: services.clock.now() };
    await services.workouts.save(finished);
    return ok(finished);
  });
}

/** Usuwa trwający trening razem z jego seriami. */
export async function discardWorkout(
  services: WorkoutServices,
  { workoutId }: { readonly workoutId: Id },
): Promise<Result<void, DomainError>> {
  return onActive(services, workoutId, async () => {
    await removeWithSets(services, workoutId);
    return ok(undefined);
  });
}

/** Usuwa zakończony trening zapisany przez pomyłkę, razem z seriami (US-10.8). */
export async function deleteFinishedWorkout(
  services: WorkoutServices,
  { workoutId }: { readonly workoutId: Id },
): Promise<Result<void, DomainError>> {
  return services.unitOfWork.run(async () => {
    const workout = await services.workouts.getById(workoutId);
    if (workout?.finishedAt === undefined) return err(WORKOUT_NOT_FOUND);
    await removeWithSets(services, workoutId);
    return ok(undefined);
  });
}

async function removeWithSets({ workouts }: WorkoutServices, workoutId: Id): Promise<void> {
  for (const set of await workouts.listSets(workoutId)) await workouts.deleteSet(set.id);
  await workouts.delete(workoutId);
}
