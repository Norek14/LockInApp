import type { Exercise, Id, WorkoutTemplate } from '../../domain/model';
import { unarchived } from '../../domain/shared/archive';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';

const NOT_FOUND: DomainError = { code: 'EXERCISE_NOT_FOUND', message: 'Nie znaleziono ćwiczenia' };

/** Aktywne treningi z planu, w których jest ćwiczenie — blokują archiwizację. */
export async function activeTemplatesUsing(
  services: Pick<AppServices, 'workoutTemplates'>,
  exerciseId: Id,
): Promise<WorkoutTemplate[]> {
  const templates = await services.workoutTemplates.list();
  return templates.filter((t) => t.exercises.some((e) => e.exerciseId === exerciseId));
}

/** Ukrywa ćwiczenie w katalogu i alternatywach; zapisane serie zostają. */
export async function archiveExercise(
  services: Pick<AppServices, 'exercises' | 'workoutTemplates' | 'clock' | 'unitOfWork'>,
  { exerciseId }: { readonly exerciseId: Id },
): Promise<Result<Exercise, DomainError>> {
  return services.unitOfWork.run(async () => {
    const exercise = await services.exercises.getById(exerciseId);
    if (!exercise) return err(NOT_FOUND);
    if (exercise.archivedAt !== undefined) return ok(exercise);
    const blockers = await activeTemplatesUsing(services, exerciseId);
    if (blockers.length > 0) {
      return err({
        code: 'EXERCISE_IN_USE',
        message: `Ćwiczenie jest w planie: ${blockers.map((t) => t.name).join(', ')}`,
      });
    }
    const archived: Exercise = { ...exercise, archivedAt: services.clock.now() };
    await services.exercises.save(archived);
    return ok(archived);
  });
}

export async function restoreExercise(
  services: Pick<AppServices, 'exercises' | 'unitOfWork'>,
  { exerciseId }: { readonly exerciseId: Id },
): Promise<Result<Exercise, DomainError>> {
  return services.unitOfWork.run(async () => {
    const exercise = await services.exercises.getById(exerciseId);
    if (!exercise) return err(NOT_FOUND);
    const restored = unarchived(exercise);
    await services.exercises.save(restored);
    return ok(restored);
  });
}
