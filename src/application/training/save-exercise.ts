import type { Exercise, Id } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import { START_WORKOUT_NAME } from '../../domain/training';
import type { AppServices } from '../services';
import { freeSlug } from '../shared/free-slug';
import { exerciseFormSchema, type ExerciseFormValues } from './exercise-form';
import type { SetValues } from './workout';

export interface SaveExerciseCommand {
  /** Brak = nowe ćwiczenie. */
  readonly id?: Id;
  readonly values: ExerciseFormValues;
}

/**
 * Dodaje lub edytuje ćwiczenie (US-10.3). Wynik startowy nowego ćwiczenia zapisujemy jako
 * zwykły zakończony trening z jedną serią — podpowiedzi i rekordy nie potrzebują wyjątków.
 */
export async function saveExercise(
  services: Pick<AppServices, 'exercises' | 'workouts' | 'unitOfWork' | 'ids' | 'clock'>,
  { id, values }: SaveExerciseCommand,
): Promise<Result<Exercise, DomainError>> {
  const parsed = exerciseFormSchema.safeParse(values);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    return err({ code: 'EXERCISE_INVALID', message: issue?.message ?? 'Niepoprawne ćwiczenie' });
  }
  const { note, holdWeight, startWeight, startReps, ...fields } = parsed.data;
  const { exercises, unitOfWork, ids } = services;

  return unitOfWork.run(async () => {
    const existing = id === undefined ? undefined : await exercises.getById(id);
    if (id !== undefined && !existing) {
      return err({ code: 'EXERCISE_NOT_FOUND', message: 'Nie znaleziono ćwiczenia' });
    }
    const exercise: Exercise = {
      id: existing?.id ?? ids.next(),
      slug:
        existing?.slug ??
        (await freeSlug(fields.name, async (slug) => Boolean(await exercises.getBySlug(slug)))),
      ...fields,
      ...(holdWeight && { holdWeight }),
      ...(note !== '' && { note }),
      ...(existing?.archivedAt !== undefined && { archivedAt: existing.archivedAt }),
    };
    await exercises.save(exercise);

    if (!existing && startWeight !== undefined && startReps !== undefined) {
      await saveStartResult(services, exercise.id, [{ weight: startWeight, reps: startReps }]);
    }
    return ok(exercise);
  });
}

/** Zapamiętany wynik jako zakończony trening „Wynik startowy”; wywołuj w transakcji. */
export async function saveStartResult(
  { workouts, ids, clock }: Pick<AppServices, 'workouts' | 'ids' | 'clock'>,
  exerciseId: Id,
  sets: readonly SetValues[],
): Promise<void> {
  const now = clock.now();
  const workoutId = ids.next();
  const entryId = ids.next();
  await workouts.save({
    id: workoutId,
    name: START_WORKOUT_NAME,
    startedAt: now,
    finishedAt: now,
    entries: [{ id: entryId, exerciseId }],
  });
  for (const { weight, reps } of sets) {
    const set = { id: ids.next(), workoutId, entryId, exerciseId, weight, reps, createdAt: now };
    await workouts.saveSet(set);
  }
}
