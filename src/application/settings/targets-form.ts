import { z } from 'zod';
import type { MacroTargets } from '../../domain/model';
import { carbsTarget } from '../../domain/plan-balance';

/**
 * Formularz celów dziennych (US-6.3): kcal, białko, tłuszcz i posiłki dziennie.
 * Węglowodany nie są polem — dopełniają kalorie: (kcal − 4·B − 9·T) / 4.
 */

const INTEGER = /^\d+$/;

const integer = (min: number, max: number, unit: string) =>
  z
    .string()
    .trim()
    .min(1, 'Wymagane')
    .regex(INTEGER, 'Wpisz liczbę całkowitą')
    .transform(Number)
    .pipe(
      z
        .number()
        .min(min, `Min. ${min.toLocaleString('pl')}${unit}`)
        .max(max, `Maks. ${max.toLocaleString('pl')}${unit}`),
    );

export const PROTEIN_FAT_EXCEED_KCAL = 'Białko i tłuszcz dają więcej kalorii niż cel';

export const targetsFormSchema = z
  .object({
    kcal: integer(800, 6000, ' kcal'),
    protein: integer(0, 400, ' g'),
    fat: integer(0, 300, ' g'),
    mealsPerDay: integer(1, 8, ''),
  })
  .refine((form) => 4 * form.protein + 9 * form.fat <= form.kcal, {
    path: ['fat'],
    error: PROTEIN_FAT_EXCEED_KCAL,
  })
  .transform(({ kcal, protein, fat, mealsPerDay }): TargetsInput => ({
    macroTargets: { kcal, protein, fat, carbs: carbsTarget(kcal, protein, fat) },
    mealsPerDay,
  }));

export interface TargetsInput {
  readonly macroTargets: MacroTargets;
  readonly mealsPerDay: number;
}

export type TargetsFormValues = z.input<typeof targetsFormSchema>;

export function targetsToFormValues({
  macroTargets,
  mealsPerDay,
}: TargetsInput): TargetsFormValues {
  return {
    kcal: String(macroTargets.kcal),
    protein: String(macroTargets.protein),
    fat: String(macroTargets.fat),
    mealsPerDay: String(mealsPerDay),
  };
}

/** Podgląd węglowodanów na żywo; `undefined`, gdy pola nie są jeszcze liczbami. */
export function previewCarbs(values: Pick<TargetsFormValues, 'kcal' | 'protein' | 'fat'>) {
  const read = (value: string) => (INTEGER.test(value.trim()) ? Number(value) : undefined);
  const [kcal, protein, fat] = [read(values.kcal), read(values.protein), read(values.fat)];
  if (kcal === undefined || protein === undefined || fat === undefined) return undefined;
  return carbsTarget(kcal, protein, fat);
}
