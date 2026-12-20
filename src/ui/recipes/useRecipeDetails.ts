import { useLiveQuery } from 'dexie-react-hooks';
import type { Id, Product, Recipe, RecipeIngredient } from '../../domain/model';
import { useServices } from '../services/services-context';

export interface RecipeDetailsData {
  readonly recipe: Recipe;
  readonly ingredients: readonly RecipeIngredient[];
  /** Produkty składników, także zarchiwizowane. */
  readonly products: readonly Product[];
}

/** `undefined` = wczytuję, `null` = brak przepisu. Odświeża się po zmianie produktów (makro). */
export function useRecipeDetails(id: Id): RecipeDetailsData | null | undefined {
  const { recipes, products } = useServices();
  return useLiveQuery(async () => {
    const recipe = await recipes.getById(id);
    if (!recipe) return null;
    const ingredients = await recipes.getIngredients(id);
    const found = await Promise.all(ingredients.map((i) => products.getById(i.productId)));
    return { recipe, ingredients, products: found.filter((p) => p !== undefined) };
  }, [recipes, products, id]);
}
