import type { ExerciseTarget, Id, WorkoutTemplate } from '../../domain/model';
import { unarchived } from '../../domain/shared/archive';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';

export const TEMPLATE_NAME_MAX_LENGTH = 60;
export const MAX_TARGET_SETS = 10;
export const MAX_TARGET_REPS = 50;
export const DEFAULT_TARGET: ExerciseTarget = { sets: 3, repMin: 8, repMax: 12 };

const NOT_FOUND: DomainError = {
  code: 'TEMPLATE_NOT_FOUND',
  message: 'Nie znaleziono treningu w planie',
};
const invalid = (message: string) => err({ code: 'TEMPLATE_INVALID', message });

const inRange = (value: number, max: number) =>
  Number.isInteger(value) && value >= 1 && value <= max;

export const isValidTarget = ({ sets, repMin, repMax }: ExerciseTarget) =>
  inRange(sets, MAX_TARGET_SETS) &&
  inRange(repMin, MAX_TARGET_REPS) &&
  inRange(repMax, MAX_TARGET_REPS) &&
  repMin <= repMax;

export interface SaveTemplateCommand {
  /** Brak = nowy trening w planie. */
  readonly id?: Id;
  readonly name: string;
  /** W kolejności wykonywania. */
  readonly exercises: readonly { readonly exerciseId: Id; readonly target: ExerciseTarget }[];
}

/** Dodaje lub zmienia stały trening (US-10.4). Zapisane treningi mają własną migawkę. */
export async function saveTemplate(
  services: Pick<AppServices, 'workoutTemplates' | 'exercises' | 'unitOfWork' | 'ids'>,
  command: SaveTemplateCommand,
): Promise<Result<WorkoutTemplate, DomainError>> {
  const name = command.name.trim();
  if (name === '') return invalid('Podaj nazwę treningu');
  if (name.length > TEMPLATE_NAME_MAX_LENGTH) {
    return invalid(`Nazwa: maks. ${String(TEMPLATE_NAME_MAX_LENGTH)} znaków`);
  }
  if (command.exercises.length === 0) return invalid('Dodaj co najmniej jedno ćwiczenie');
  if (!command.exercises.every((e) => isValidTarget(e.target))) {
    return invalid('Niepoprawna liczba serii lub powtórzeń');
  }
  const exerciseIds = command.exercises.map((e) => e.exerciseId);
  if (new Set(exerciseIds).size !== exerciseIds.length) {
    return invalid('To samo ćwiczenie jest w treningu dwa razy');
  }

  const { workoutTemplates, exercises, unitOfWork, ids } = services;
  return unitOfWork.run(async () => {
    for (const id of exerciseIds) {
      if (!(await exercises.getById(id))) return invalid('Trening zawiera nieznane ćwiczenie');
    }
    const existing =
      command.id === undefined ? undefined : await workoutTemplates.getById(command.id);
    if (command.id !== undefined && !existing) return err(NOT_FOUND);

    const all = await workoutTemplates.list({ includeArchived: true });
    const previousIds = new Map(existing?.exercises.map((e) => [e.exerciseId, e.id]));
    const template: WorkoutTemplate = {
      ...(existing ?? {
        id: ids.next(),
        position: Math.max(-1, ...all.map((t) => t.position)) + 1,
      }),
      name,
      exercises: command.exercises.map(({ exerciseId, target }) => ({
        id: previousIds.get(exerciseId) ?? ids.next(),
        exerciseId,
        target,
      })),
    };
    await workoutTemplates.save(template);
    return ok(template);
  });
}

/** Zamienia trening miejscami z poprzednim aktywnym w planie; pierwszy zostaje na miejscu. */
export async function moveTemplateUp(
  services: Pick<AppServices, 'workoutTemplates' | 'unitOfWork'>,
  { templateId }: { readonly templateId: Id },
): Promise<Result<void, DomainError>> {
  const { workoutTemplates, unitOfWork } = services;
  return unitOfWork.run(async () => {
    const templates = await workoutTemplates.list();
    const index = templates.findIndex((t) => t.id === templateId);
    const current = templates[index];
    if (!current) return err(NOT_FOUND);
    const previous = templates[index - 1];
    if (previous) {
      await workoutTemplates.save({ ...current, position: previous.position });
      await workoutTemplates.save({ ...previous, position: current.position });
    }
    return ok(undefined);
  });
}

export async function archiveTemplate(
  services: Pick<AppServices, 'workoutTemplates' | 'unitOfWork' | 'clock'>,
  { templateId }: { readonly templateId: Id },
): Promise<Result<WorkoutTemplate, DomainError>> {
  return services.unitOfWork.run(async () => {
    const template = await services.workoutTemplates.getById(templateId);
    if (!template) return err(NOT_FOUND);
    const archived: WorkoutTemplate = {
      ...template,
      archivedAt: template.archivedAt ?? services.clock.now(),
    };
    await services.workoutTemplates.save(archived);
    return ok(archived);
  });
}

export async function restoreTemplate(
  services: Pick<AppServices, 'workoutTemplates' | 'unitOfWork'>,
  { templateId }: { readonly templateId: Id },
): Promise<Result<WorkoutTemplate, DomainError>> {
  return services.unitOfWork.run(async () => {
    const template = await services.workoutTemplates.getById(templateId);
    if (!template) return err(NOT_FOUND);
    const restored = unarchived(template);
    await services.workoutTemplates.save(restored);
    return ok(restored);
  });
}
