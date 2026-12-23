import { z } from 'zod';
import {
  MOVEMENT_PATTERNS,
  MUSCLES,
  type Exercise,
  type MovementPattern,
  type Muscle,
} from '../../domain/model';
import { slugify } from '../../domain/slug';
import { kilogramsText, parseKilograms } from '../../domain/weight';

/** Formularz ćwiczenia (US-10.3); ten sam schemat waliduje pola i use case `saveExercise`. */

export const EXERCISE_NAME_MAX_LENGTH = 80;
export const EXERCISE_NOTE_MAX_LENGTH = 300;
/** 500 kg — powyżej to na pewno literówka. */
export const MAX_WEIGHT = 500_000;
export const MAX_REPS = 100;
export const START_RESULT_INCOMPLETE = 'Podaj ciężar i powtórzenia albo zostaw oba pola puste';

const choice = <T extends string>(values: readonly T[], message: string) =>
  z
    .string()
    .refine((value) => (values as readonly string[]).includes(value), message)
    .transform((value) => value as T);

/** Kilogramy z klawiatury → gramy. */
export const weightSchema = z
  .string()
  .trim()
  .min(1, 'Podaj ciężar')
  .transform((value, ctx) => {
    const grams = parseKilograms(value);
    if (grams === undefined) {
      ctx.addIssue({ code: 'custom', message: 'Wpisz liczbę, np. 22,5' });
      return z.NEVER;
    }
    return grams;
  })
  .pipe(z.number().max(MAX_WEIGHT, 'Maks. 500 kg'));

export const repsSchema = z
  .string()
  .trim()
  .min(1, 'Podaj powtórzenia')
  .regex(/^\d+$/, 'Wpisz liczbę całkowitą')
  .transform(Number)
  .pipe(
    z
      .number()
      .min(1, 'Min. 1')
      .max(MAX_REPS, `Maks. ${String(MAX_REPS)}`),
  );

const optional = <T extends z.ZodType<unknown, string>>(schema: T) =>
  z
    .string()
    .trim()
    .transform((value) => (value === '' ? undefined : value))
    .pipe(schema.optional());

export const exerciseFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Podaj nazwę')
      .max(EXERCISE_NAME_MAX_LENGTH, `Maks. ${String(EXERCISE_NAME_MAX_LENGTH)} znaków`)
      .refine((name) => slugify(name) !== '', 'Nazwa musi zawierać litery lub cyfry'),
    muscle: choice<Muscle>(MUSCLES, 'Wybierz partię'),
    pattern: choice<MovementPattern>(MOVEMENT_PATTERNS, 'Wybierz ruch'),
    weightStep: weightSchema.pipe(z.number().positive('Musi być większe od 0')),
    holdWeight: z.boolean(),
    note: z
      .string()
      .trim()
      .max(EXERCISE_NOTE_MAX_LENGTH, `Maks. ${String(EXERCISE_NOTE_MAX_LENGTH)} znaków`),
    /** Wynik, który pamiętam sprzed aplikacji — tylko przy dodawaniu. */
    startWeight: optional(weightSchema),
    startReps: optional(repsSchema),
  })
  .refine((form) => (form.startWeight === undefined) === (form.startReps === undefined), {
    path: ['startReps'],
    error: START_RESULT_INCOMPLETE,
  });

export type ExerciseFormValues = z.input<typeof exerciseFormSchema>;
export type ExerciseFormOutput = z.output<typeof exerciseFormSchema>;

export const EMPTY_EXERCISE_FORM: ExerciseFormValues = {
  name: '',
  muscle: '',
  pattern: '',
  weightStep: '2,5',
  holdWeight: false,
  note: '',
  startWeight: '',
  startReps: '',
};

export function exerciseToFormValues(exercise: Exercise): ExerciseFormValues {
  return {
    ...EMPTY_EXERCISE_FORM,
    name: exercise.name,
    muscle: exercise.muscle,
    pattern: exercise.pattern,
    weightStep: kilogramsText(exercise.weightStep),
    holdWeight: exercise.holdWeight ?? false,
    note: exercise.note ?? '',
  };
}
