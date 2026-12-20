import type { Product, Recipe } from '../../domain/model';

export const IMPORT_FILES = ['products.csv', 'recipes.csv', 'recipe_ingredients.csv'] as const;
export type ImportFileName = (typeof IMPORT_FILES)[number];

/** Treść plików wybranych przez użytkownika; brak klucza = brak pliku. */
export type ImportFiles = Partial<Record<ImportFileName, string>>;

export type IssueLevel = 'critical' | 'warning';

export interface ImportIssue {
  readonly file: ImportFileName;
  /** Numer linii w pliku (nagłówek = 1); brak = problem całego pliku. */
  readonly line?: number;
  readonly column?: string;
  readonly level: IssueLevel;
  readonly message: string;
}

export type ProductRow = Omit<Product, 'id' | 'archivedAt'> & { readonly line: number };
export type RecipeRow = Omit<Recipe, 'id' | 'archivedAt' | 'updatedAt'> & {
  readonly line: number;
};
export interface IngredientRow {
  readonly line: number;
  readonly recipeSlug: string;
  readonly productSlug: string;
  readonly quantity: number;
}

/** Poprawne wiersze trzech plików (wiersze z błędami krytycznymi są pominięte). */
export interface ImportBundle {
  readonly products: readonly ProductRow[];
  readonly recipes: readonly RecipeRow[];
  readonly ingredients: readonly IngredientRow[];
}
