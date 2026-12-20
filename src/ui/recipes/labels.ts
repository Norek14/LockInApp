import type { RecipeCategory, RecipeTaste } from '../../domain/model';
import type { RecipeSort } from '../../domain/recipe-summary';

/** Kolejność = kolejność posiłków w ciągu dnia. */
export const RECIPE_CATEGORY_LABELS: Readonly<Record<RecipeCategory, string>> = {
  breakfast: 'Śniadanie',
  lunch: 'Obiad',
  dinner: 'Kolacja',
  snack: 'Przekąska',
};

export const TASTE_LABELS: Readonly<Record<RecipeTaste, string>> = {
  sweet: 'Słodkie',
  savory: 'Wytrawne',
};

export const SORT_LABELS: Readonly<Record<RecipeSort, string>> = {
  name: 'Nazwa',
  protein_density: 'Białko na 100 kcal',
  kcal: 'Najmniej kcal',
  time: 'Najkrótszy czas',
};

/** Progi filtra czasu przygotowania (minuty). */
export const TIME_LIMITS = [15, 30] as const;

export const formatNumber = (value: number) =>
  value.toLocaleString('pl', { maximumFractionDigits: 1 });

/** „1 porcja”, „4 porcje”, „12 porcji”. */
export { portionsText as servingsLabel } from '../../domain/shared/plural';
