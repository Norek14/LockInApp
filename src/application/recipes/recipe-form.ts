import { z } from 'zod';
import {
  RECIPE_CATEGORIES,
  RECIPE_TASTES,
  type Recipe,
  type RecipeCategory,
  type RecipeIngredient,
  type RecipeTaste,
} from '../../domain/model';
import { slugify } from '../../domain/slug';
import { normalizeEquipment } from '../import/schemas';

/**
 * Formularz przepisu (US-3.3). Pola liczbowe jako tekst z klawiatury numerycznej; ten sam schemat
 * waliduje formularz (zodResolver) i use case `saveRecipe`.
 */

export const NO_INGREDIENTS = 'Dodaj co najmniej jeden składnik';
export const DUPLICATE_INGREDIENT = 'Ten produkt jest już w przepisie';
export const RECIPE_NAME_MAX_LENGTH = 120;
export const MAX_PREP_MINUTES = 600;
export const MAX_FRIDGE_DAYS = 30;
export const MAX_QUANTITY = 10_000;
export const INSTRUCTIONS_MAX_LENGTH = 4000;

const INTEGER = /^\d+$/;

const integer = (requiredMessage: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(1, requiredMessage)
    .regex(INTEGER, 'Wpisz liczbę całkowitą')
    .transform(Number)
    .pipe(
      z
        .number()
        .min(min, min === 1 ? 'Musi być większe od 0' : `Min. ${String(min)}`)
        .max(max, `Maks. ${max.toLocaleString('pl')}`),
    );

const choice = <T extends string>(values: readonly T[], message: string) =>
  z
    .string()
    .refine((value) => (values as readonly string[]).includes(value), message)
    .transform((value) => value as T);

const ingredientSchema = z.object({
  productId: z.string().min(1),
  quantity: integer('Podaj ilość', 1, MAX_QUANTITY),
});

export const recipeFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Podaj nazwę')
    .max(RECIPE_NAME_MAX_LENGTH, `Maks. ${String(RECIPE_NAME_MAX_LENGTH)} znaków`)
    .refine((name) => slugify(name) !== '', 'Nazwa musi zawierać litery lub cyfry'),
  category: choice<RecipeCategory>(RECIPE_CATEGORIES, 'Wybierz posiłek'),
  taste: choice<RecipeTaste>(RECIPE_TASTES, 'Wybierz smak'),
  prepMinutes: integer('Podaj czas przygotowania', 0, MAX_PREP_MINUTES),
  fridgeDays: z
    .string()
    .trim()
    .transform((value) => (value === '' ? undefined : value))
    .pipe(integer('', 1, MAX_FRIDGE_DAYS).optional()),
  freezable: z.boolean(),
  /** Etykiety oddzielone przecinkami lub średnikami. */
  equipment: z.string().transform((raw) => normalizeEquipment(raw.replace(/,/g, ';'))),
  instructions: z
    .string()
    .trim()
    .max(INSTRUCTIONS_MAX_LENGTH, `Maks. ${INSTRUCTIONS_MAX_LENGTH.toLocaleString('pl')} znaków`),
  ingredients: z
    .array(ingredientSchema)
    .min(1, NO_INGREDIENTS)
    .refine(
      (rows) => new Set(rows.map((row) => row.productId)).size === rows.length,
      DUPLICATE_INGREDIENT,
    ),
});

export type RecipeFormValues = z.input<typeof recipeFormSchema>;
export type RecipeFormOutput = z.output<typeof recipeFormSchema>;
export type IngredientFormValues = RecipeFormValues['ingredients'][number];

export const EMPTY_RECIPE_FORM: RecipeFormValues = {
  name: '',
  category: '',
  taste: 'savory',
  prepMinutes: '',
  fridgeDays: '',
  freezable: false,
  equipment: '',
  instructions: '',
  ingredients: [],
};

/** Wartości startowe formularza edycji istniejącego przepisu. */
export function recipeToFormValues(
  recipe: Recipe,
  ingredients: readonly RecipeIngredient[],
): RecipeFormValues {
  return {
    name: recipe.name,
    category: recipe.category,
    taste: recipe.taste,
    prepMinutes: String(recipe.prepMinutes),
    fridgeDays: recipe.fridgeDays === undefined ? '' : String(recipe.fridgeDays),
    freezable: recipe.freezable,
    equipment: recipe.equipment.join(', '),
    instructions: recipe.instructions,
    ingredients: ingredients.map((i) => ({ productId: i.productId, quantity: String(i.quantity) })),
  };
}

/** Ilość z pola składnika do podglądu makro na żywo; niepoprawna = pomijamy składnik. */
export function readQuantity(value: string): number | undefined {
  const trimmed = value.trim();
  if (!INTEGER.test(trimmed)) return undefined;
  const quantity = Number(trimmed);
  return quantity > 0 ? quantity : undefined;
}
