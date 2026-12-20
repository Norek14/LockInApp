import { quantityInGrams, type Macros } from './macros';
import type { Id, Product, RecipeIngredient } from './model';

export const MIN_SERVINGS = 1;
export const MAX_SERVINGS = 20;

/** Liczba porcji w dozwolonym zakresie (całkowita); śmieci → 1 porcja. */
export function clampServings(value: number): number {
  if (!Number.isFinite(value)) return MIN_SERVINGS;
  return Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, Math.trunc(value)));
}

export interface ScaledIngredient {
  readonly id: Id;
  /** `undefined` = składnik wskazuje na nieistniejący produkt. */
  readonly product: Product | undefined;
  /** Ilość na wszystkie porcje w jednostce bazowej produktu (int, bo int × int). */
  readonly quantity: number;
  /** To samo w gramach (ml) — dla `szt` przez `gramsPerPiece`. */
  readonly grams: number | undefined;
}

/** Składniki przeliczone na `servings` porcji, posortowane po nazwie produktu. */
export function scaleIngredients(
  ingredients: readonly RecipeIngredient[],
  products: readonly Product[],
  servings: number,
): ScaledIngredient[] {
  const productById = new Map<Id, Product>(products.map((p) => [p.id, p]));
  return ingredients
    .map(({ id, productId, quantity: perServing }) => {
      const product = productById.get(productId);
      const quantity = perServing * servings;
      return {
        id,
        product,
        quantity,
        grams: product && quantityInGrams(product, quantity),
      };
    })
    .sort((a, b) => (a.product?.name ?? '').localeCompare(b.product?.name ?? '', 'pl'));
}

/** Makro całego garnka: makro porcji × liczba porcji. */
export function scaleMacros(perServing: Macros, servings: number): Macros {
  return {
    kcal: perServing.kcal * servings,
    protein: perServing.protein * servings,
    carbs: perServing.carbs * servings,
    fat: perServing.fat * servings,
  };
}
