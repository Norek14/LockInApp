import type { Id, Timestamp } from './common';

export const RECIPE_CATEGORIES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type RecipeCategory = (typeof RECIPE_CATEGORIES)[number];

export const RECIPE_TASTES = ['sweet', 'savory'] as const;
export type RecipeTaste = (typeof RECIPE_TASTES)[number];

export interface Recipe {
  readonly id: Id;
  readonly slug: string;
  readonly name: string;
  readonly category: RecipeCategory;
  readonly taste: RecipeTaste;
  readonly prepMinutes: number;
  readonly fridgeDays?: number;
  readonly freezable: boolean;
  /** Etykiety sprzętu, np. ["Patelnia", "Blender"]. */
  readonly equipment: readonly string[];
  readonly instructions: string;
  readonly archivedAt?: Timestamp;
  readonly updatedAt: Timestamp;
}

/** Składnik przepisu; jeden produkt występuje w przepisie co najwyżej raz. */
export interface RecipeIngredient {
  readonly id: Id;
  readonly recipeId: Id;
  readonly productId: Id;
  /** Ilość na porcję w jednostce bazowej produktu (int). */
  readonly quantity: number;
}
