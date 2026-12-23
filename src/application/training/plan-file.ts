import { z } from 'zod';
import { MOVEMENT_PATTERNS, MUSCLES, type Exercise, type Id } from '../../domain/model';
import { unarchived } from '../../domain/shared/archive';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import { slugify } from '../../domain/slug';
import type { AppServices } from '../services';
import {
  EXERCISE_NAME_MAX_LENGTH,
  EXERCISE_NOTE_MAX_LENGTH,
  MAX_REPS,
  MAX_WEIGHT,
} from './exercise-form';
import { saveStartResult } from './save-exercise';
import { isValidTarget, TEMPLATE_NAME_MAX_LENGTH } from './workout-template';

/** Plan treningowy z pliku JSON (US-10.11). Ćwiczenia rozpoznajemy po slugu nazwy. */

export const PLAN_FORMAT = 'lockin-training-plan';

const kilograms = z
  .number()
  .min(0)
  .max(MAX_WEIGHT / 1000)
  .transform((kg) => Math.round(kg * 1000));
const exerciseName = z
  .string()
  .trim()
  .max(EXERCISE_NAME_MAX_LENGTH)
  .refine((name) => slugify(name) !== '');

const planFileSchema = z
  .object({
    format: z.literal(PLAN_FORMAT),
    version: z.literal(1),
    exercises: z.array(
      z.object({
        name: exerciseName,
        muscle: z.enum(MUSCLES),
        pattern: z.enum(MOVEMENT_PATTERNS),
        weightStepKg: kilograms.pipe(z.number().positive()),
        holdWeight: z.literal(true).exactOptional(),
        note: z.string().trim().min(1).max(EXERCISE_NOTE_MAX_LENGTH).exactOptional(),
        /** Ostatni wynik, seria po serii. */
        lastResult: z
          .array(z.object({ kg: kilograms, reps: z.number().int().min(1).max(MAX_REPS) }))
          .min(1)
          .exactOptional(),
      }),
    ),
    workouts: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(TEMPLATE_NAME_MAX_LENGTH),
          exercises: z
            .array(
              z
                .object({
                  name: exerciseName,
                  sets: z.number(),
                  repMin: z.number(),
                  repMax: z.number(),
                })
                .refine(isValidTarget),
            )
            .min(1),
        }),
      )
      .min(1),
  })
  .superRefine(({ exercises, workouts }, ctx) => {
    const report = (path: PropertyKey[]) => {
      ctx.addIssue({ code: 'custom', path });
    };
    const known = new Set<string>();
    exercises.forEach(({ name }, i) => {
      if (known.has(slugify(name))) report(['exercises', i, 'name']);
      known.add(slugify(name));
    });
    const names = new Set<string>();
    workouts.forEach((workout, w) => {
      if (names.has(workout.name)) report(['workouts', w, 'name']);
      names.add(workout.name);
      const used = new Set<string>();
      workout.exercises.forEach(({ name }, e) => {
        const slug = slugify(name);
        if (!known.has(slug) || used.has(slug)) report(['workouts', w, 'exercises', e, 'name']);
        used.add(slug);
      });
    });
  });

export type PlanFile = z.output<typeof planFileSchema>;

export interface PlanPreview {
  readonly plan: PlanFile;
  readonly newExercises: number;
  readonly newWorkouts: readonly string[];
  /** Treningi o tej samej nazwie, które dostaną ćwiczenia z pliku. */
  readonly replacedWorkouts: readonly string[];
}

const NOT_A_PLAN: DomainError = {
  code: 'PLAN_NOT_A_PLAN',
  message: 'To nie jest plik planu treningowego LockIn',
};

const SECTIONS: Readonly<Record<string, string>> = { exercises: 'ćwiczenie', workouts: 'trening' };

/** „trening 2, exercises.1.name” — pozycje liczone od 1. */
function describePath([section, index, ...field]: readonly PropertyKey[]): string {
  const name = SECTIONS[String(section)] ?? String(section);
  if (typeof index !== 'number') return name;
  const rest = field.map((f) => (typeof f === 'number' ? String(f + 1) : String(f))).join('.');
  return [`${name} ${String(index + 1)}`, rest].filter((part) => part !== '').join(', ');
}

/** Sprawdza plik i mówi, co się zmieni; niczego nie zapisuje. */
export async function readPlanFile(
  { exercises, workoutTemplates }: Pick<AppServices, 'exercises' | 'workoutTemplates'>,
  text: string,
): Promise<Result<PlanPreview, DomainError>> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return err(NOT_A_PLAN);
  }
  if (typeof json !== 'object' || json === null || !('format' in json)) return err(NOT_A_PLAN);
  if (json.format !== PLAN_FORMAT) return err(NOT_A_PLAN);
  const parsed = planFileSchema.safeParse(json);
  if (!parsed.success) {
    const where = describePath(parsed.error.issues[0]?.path ?? []);
    return err({ code: 'PLAN_INVALID', message: `Błąd w pliku planu (${where})` });
  }

  const plan = parsed.data;
  const slugs = new Set((await exercises.list({ includeArchived: true })).map((e) => e.slug));
  const current = new Set((await workoutTemplates.list()).map((t) => t.name));
  const names = plan.workouts.map((w) => w.name);
  return ok({
    plan,
    newExercises: plan.exercises.filter((e) => !slugs.has(slugify(e.name))).length,
    newWorkouts: names.filter((name) => !current.has(name)),
    replacedWorkouts: names.filter((name) => current.has(name)),
  });
}

/**
 * Zapisuje plan w jednej transakcji. Ćwiczenia z katalogu zostają bez zmian (najwyżej wracają
 * z archiwum), a wynik z pliku dostają tylko nowe. Pozostałe treningi planu nie są ruszane.
 */
export async function applyPlanFile(
  services: Pick<
    AppServices,
    'exercises' | 'workoutTemplates' | 'workouts' | 'unitOfWork' | 'ids' | 'clock'
  >,
  plan: PlanFile,
): Promise<void> {
  const { exercises, workoutTemplates, unitOfWork, ids } = services;
  await unitOfWork.run(async () => {
    const idBySlug = new Map<string, Id>();
    for (const planned of plan.exercises) {
      const { name, muscle, pattern, weightStepKg, holdWeight, note, lastResult } = planned;
      const slug = slugify(name);
      const existing = await exercises.getBySlug(slug);
      const exercise: Exercise = existing ?? {
        id: ids.next(),
        slug,
        name,
        muscle,
        pattern,
        weightStep: weightStepKg,
        ...(holdWeight && { holdWeight }),
        ...(note !== undefined && { note }),
      };
      idBySlug.set(slug, exercise.id);
      if (!existing) await exercises.save(exercise);
      else if (existing.archivedAt !== undefined) await exercises.save(unarchived(existing));
      if (!existing && lastResult) {
        const sets = lastResult.map(({ kg, reps }) => ({ weight: kg, reps }));
        await saveStartResult(services, exercise.id, sets);
      }
    }

    const active = await workoutTemplates.list();
    const all = await workoutTemplates.list({ includeArchived: true });
    let position = Math.max(-1, ...all.map((t) => t.position));
    for (const workout of plan.workouts) {
      const existing = active.find((t) => t.name === workout.name);
      await workoutTemplates.save({
        ...(existing ?? { id: ids.next(), name: workout.name, position: ++position }),
        exercises: workout.exercises.flatMap(({ name, sets, repMin, repMax }) => {
          const exerciseId = idBySlug.get(slugify(name));
          return exerciseId === undefined
            ? []
            : [{ id: ids.next(), exerciseId, target: { sets, repMin, repMax } }];
        }),
      });
    }
  });
}
