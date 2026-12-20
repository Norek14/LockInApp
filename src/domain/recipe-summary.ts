import { recipeMacros, type MacroIngredient, type Macros } from './macros';
import type { Id, Product, Recipe, RecipeCategory, RecipeIngredient, RecipeTaste } from './model';
import { matchesQuery } from './search';

/** Przepis z makro 1 porcji, policzonym w locie z aktualnych produktów. */
export interface RecipeSummary {
  readonly recipe: Recipe;
  readonly macros: Macros;
  /** Gramy białka na 100 kcal porcji (0, gdy przepis nie ma kalorii). */
  readonly proteinPer100Kcal: number;
  /** Składniki wskazujące na nieistniejący produkt — makro jest wtedy niepełne. */
  readonly missingProducts: number;
}

export function proteinPer100Kcal(macros: Macros): number {
  return macros.kcal > 0 ? (macros.protein / macros.kcal) * 100 : 0;
}

/** Zaokrąglenie do wyświetlania: kcal do całości, makroskładniki do 0,1 g. */
export function roundMacros(macros: Macros): Macros {
  const tenth = (value: number) => Math.round(value * 10) / 10;
  return {
    kcal: Math.round(macros.kcal),
    protein: tenth(macros.protein),
    carbs: tenth(macros.carbs),
    fat: tenth(macros.fat),
  };
}

/**
 * Makro wszystkich przepisów naraz. `products` powinny obejmować także zarchiwizowane —
 * przepis z historii nadal ich używa.
 */
export function summarizeRecipes(
  recipes: readonly Recipe[],
  ingredients: readonly RecipeIngredient[],
  products: readonly Product[],
): RecipeSummary[] {
  const productById = new Map<Id, Product>(products.map((p) => [p.id, p]));
  const byRecipe = new Map<Id, RecipeIngredient[]>();
  for (const ingredient of ingredients) {
    const list = byRecipe.get(ingredient.recipeId);
    if (list) list.push(ingredient);
    else byRecipe.set(ingredient.recipeId, [ingredient]);
  }

  return recipes.map((recipe) => {
    const resolved: MacroIngredient[] = [];
    let missingProducts = 0;
    for (const { productId, quantity } of byRecipe.get(recipe.id) ?? []) {
      const product = productById.get(productId);
      if (product) resolved.push({ product, quantity });
      else missingProducts++;
    }
    const macros = recipeMacros(resolved);
    return { recipe, macros, proteinPer100Kcal: proteinPer100Kcal(macros), missingProducts };
  });
}

export interface RecipeFilter {
  readonly query?: string;
  readonly category?: RecipeCategory;
  readonly taste?: RecipeTaste;
  /** `true` = tylko nadające się do mrożenia. */
  readonly freezable?: boolean;
  /** Maksymalny czas przygotowania w minutach (włącznie). */
  readonly maxMinutes?: number;
}

export const RECIPE_SORTS = ['name', 'protein_density', 'kcal', 'time'] as const;
export type RecipeSort = (typeof RECIPE_SORTS)[number];

const byName = (a: RecipeSummary, b: RecipeSummary) =>
  a.recipe.name.localeCompare(b.recipe.name, 'pl');

const COMPARATORS: Readonly<Record<RecipeSort, (a: RecipeSummary, b: RecipeSummary) => number>> = {
  name: byName,
  protein_density: (a, b) => b.proteinPer100Kcal - a.proteinPer100Kcal || byName(a, b),
  kcal: (a, b) => a.macros.kcal - b.macros.kcal || byName(a, b),
  time: (a, b) => a.recipe.prepMinutes - b.recipe.prepMinutes || byName(a, b),
};

export function filterRecipes(
  summaries: readonly RecipeSummary[],
  filter: RecipeFilter,
  sort: RecipeSort = 'name',
): RecipeSummary[] {
  const { query = '', category, taste, freezable, maxMinutes } = filter;
  return summaries
    .filter(
      ({ recipe }) =>
        (category === undefined || recipe.category === category) &&
        (taste === undefined || recipe.taste === taste) &&
        (freezable !== true || recipe.freezable) &&
        (maxMinutes === undefined || recipe.prepMinutes <= maxMinutes) &&
        matchesQuery(recipe.name, query),
    )
    .sort(COMPARATORS[sort]);
}
