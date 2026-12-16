import type { Id, Timestamp } from './common';

export interface Recipe {
  readonly id: Id;
  readonly slug: string;
  readonly name: string;
  readonly category: string;
  readonly taste: string;
  readonly prepMinutes: number;
  readonly fridgeDays?: number;
  readonly freezable: boolean;
  readonly equipment: string;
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
