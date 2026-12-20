import type { Product } from './model';

export interface Macros {
  readonly kcal: number;
  readonly protein: number;
  readonly carbs: number;
  readonly fat: number;
}

export const ZERO_MACROS: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

type MacroSource = Pick<
  Product,
  'baseUnit' | 'gramsPerPiece' | 'kcal' | 'protein' | 'carbs' | 'fat'
>;

export interface MacroIngredient {
  readonly product: MacroSource;
  /** Ilość w jednostce bazowej produktu (g, ml lub szt). */
  readonly quantity: number;
}

/** Ilość w gramach (lub ml) do liczenia makro; dla `szt` przez `gramsPerPiece`. */
export function quantityInGrams(product: MacroSource, quantity: number): number {
  return product.baseUnit === 'szt' ? quantity * (product.gramsPerPiece ?? 0) : quantity;
}

export function addMacros(a: Macros, b: Macros): Macros {
  return {
    kcal: a.kcal + b.kcal,
    protein: a.protein + b.protein,
    carbs: a.carbs + b.carbs,
    fat: a.fat + b.fat,
  };
}

export function ingredientMacros({ product, quantity }: MacroIngredient): Macros {
  const factor = quantityInGrams(product, quantity) / 100;
  return {
    kcal: factor * product.kcal,
    protein: factor * product.protein,
    carbs: factor * product.carbs,
    fat: factor * product.fat,
  };
}

/** Makro 1 porcji (docs/import-format.md §6). Bez zaokrągleń — zaokrągla dopiero wyświetlanie. */
export function recipeMacros(ingredients: readonly MacroIngredient[]): Macros {
  return ingredients.map(ingredientMacros).reduce(addMacros, ZERO_MACROS);
}

/** Suma makroskładników na 100 g/ml — nie może przekraczać 100. */
export function macroMassPer100(product: Pick<Product, 'protein' | 'carbs' | 'fat'>): number {
  return product.protein + product.carbs + product.fat;
}

/** Względne odchylenie deklarowanych kcal od 4·B + 4·W + 9·T (0.2 = 20%). */
export function kcalDeviation(
  product: Pick<Product, 'kcal' | 'protein' | 'carbs' | 'fat'>,
): number {
  const computed = 4 * product.protein + 4 * product.carbs + 9 * product.fat;
  if (product.kcal === 0) return computed === 0 ? 0 : Number.POSITIVE_INFINITY;
  return Math.abs(computed - product.kcal) / product.kcal;
}
