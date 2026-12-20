import { z } from 'zod';
import {
  BASE_UNITS,
  PRODUCT_CATEGORIES,
  RECIPE_CATEGORIES,
  RECIPE_TASTES,
} from '../../domain/model';
import { isValidSlug, SLUG_MAX_LENGTH } from '../../domain/slug';

/**
 * Schematy wierszy CSV wg docs/import-format.md §3–5. Wejście: obiekt kolumna → przycięty tekst,
 * gdzie puste pole to `undefined`. Komunikaty po polsku; kolumnę dopisuje raport (US-1.3).
 */

const REQUIRED = { error: 'wymagana wartość' };
const DECIMAL = /^-?\d+(\.\d+)?$/;
const INTEGER = /^-?\d+$/;

const text = (label: string, max: number) =>
  z.string(REQUIRED).max(max, `${label}: maks. ${String(max)} znaków`);

const slug = () =>
  z.string(REQUIRED).superRefine((value, ctx) => {
    if (!isValidSlug(value)) {
      ctx.addIssue({
        code: 'custom',
        message: `niepoprawny slug „${value}” – dozwolone małe litery, cyfry i pojedyncze myślniki (maks. ${String(SLUG_MAX_LENGTH)} znaków)`,
      });
    }
  });

const enumOf = <T extends string>(values: readonly T[]) =>
  z
    .string(REQUIRED)
    .superRefine((value, ctx) => {
      if (!values.includes(value as T)) {
        ctx.addIssue({
          code: 'custom',
          message: `nieznana wartość „${value}” (dozwolone: ${values.join(', ')})`,
        });
      }
    })
    .transform((value) => value as T);

const bound = (label: string, min: number, exclusive: boolean) =>
  exclusive
    ? z.number().gt(min, `${label} musi być > ${String(min)}`)
    : z.number().min(min, `${label} musi być ≥ ${String(min)}`);

const decimal = (label: string, min: number, { exclusive = false } = {}) =>
  z
    .string(REQUIRED)
    .regex(DECIMAL, `${label} musi być liczbą z kropką dziesiętną, np. 12.5`)
    .transform(Number)
    .pipe(bound(label, min, exclusive));

const integer = (label: string, min: number, { exclusive = false } = {}) =>
  z
    .string(REQUIRED)
    .regex(INTEGER, `${label} musi być liczbą całkowitą`)
    .transform(Number)
    .pipe(bound(label, min, exclusive));

const bool = (label: string) =>
  z
    .string(REQUIRED)
    .regex(/^(true|false)$/i, `${label}: dozwolone wartości true lub false`)
    .transform((value) => value.toLowerCase() === 'true');

/** Trim, pierwsza litera wielka, bez duplikatów (`patelnia;Patelnia` → `["Patelnia"]`). */
export function normalizeEquipment(raw: string | undefined): string[] {
  const labels = (raw ?? '')
    .split(';')
    .map((label) => label.trim())
    .filter((label) => label !== '')
    .map((label) => label.charAt(0).toLocaleUpperCase('pl') + label.slice(1));
  return [...new Set(labels)];
}

export const productRowSchema = z
  .object({
    slug: slug(),
    name: text('nazwa', 120),
    category: enumOf(PRODUCT_CATEGORIES),
    base_unit: enumOf(BASE_UNITS),
    grams_per_piece: decimal('waga sztuki', 0, { exclusive: true }).optional(),
    kcal_per_100: decimal('kcal', 0),
    protein_per_100: decimal('białko', 0),
    carbs_per_100: decimal('węglowodany', 0),
    fat_per_100: decimal('tłuszcz', 0),
    package_size: integer('wielkość opakowania', 0, { exclusive: true }),
    package_label: z.string().optional(),
    is_staple: bool('is_staple'),
  })
  .superRefine((row, ctx) => {
    if (row.base_unit === 'szt' && row.grams_per_piece === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['grams_per_piece'],
        message: 'waga sztuki jest wymagana dla jednostki szt',
      });
    }
    if (row.base_unit !== 'szt' && row.grams_per_piece !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['grams_per_piece'],
        message: `waga sztuki musi być pusta dla jednostki ${row.base_unit}`,
      });
    }
    if (row.protein_per_100 + row.carbs_per_100 + row.fat_per_100 > 100) {
      ctx.addIssue({
        code: 'custom',
        message: 'suma białka, węglowodanów i tłuszczu przekracza 100 g na 100 g',
      });
    }
  });

export const recipeRowSchema = z.object({
  slug: slug(),
  name: text('nazwa', 120),
  category: enumOf(RECIPE_CATEGORIES),
  taste: enumOf(RECIPE_TASTES),
  prep_minutes: integer('czas przygotowania', 0),
  fridge_days: integer('dni w lodówce', 1).optional(),
  freezable: bool('freezable'),
  equipment: z.string().optional().transform(normalizeEquipment),
  instructions: z
    .string()
    .transform((value) => value.replace(/\r\n?/g, '\n'))
    .pipe(z.string().max(4000, 'instrukcje: maks. 4000 znaków'))
    .optional(),
});

export const ingredientRowSchema = z.object({
  recipe_slug: slug(),
  product_slug: slug(),
  quantity: integer('ilość', 0, { exclusive: true }),
});

export interface ColumnSpec {
  readonly name: string;
  readonly required: boolean;
}

const columns = (required: string[], optional: string[]): ColumnSpec[] => [
  ...required.map((name) => ({ name, required: true })),
  ...optional.map((name) => ({ name, required: false })),
];

export const PRODUCT_COLUMNS = columns(
  [
    'slug',
    'name',
    'category',
    'base_unit',
    'kcal_per_100',
    'protein_per_100',
    'carbs_per_100',
    'fat_per_100',
    'package_size',
    'is_staple',
  ],
  ['grams_per_piece', 'package_label'],
);

export const RECIPE_COLUMNS = columns(
  ['slug', 'name', 'category', 'taste', 'prep_minutes', 'freezable'],
  ['fridge_days', 'equipment', 'instructions'],
);

export const INGREDIENT_COLUMNS = columns(['recipe_slug', 'product_slug', 'quantity'], []);
