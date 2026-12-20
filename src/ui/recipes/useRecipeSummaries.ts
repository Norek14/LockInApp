import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { summarizeRecipes, type RecipeSummary } from '../../domain/recipe-summary';
import { useServices } from '../services/services-context';

/**
 * Aktywne przepisy z makro porcji, odświeżane po każdej zmianie przepisów lub produktów.
 * Makro liczymy raz na zmianę danych (useMemo), nie przy każdym filtrowaniu. `undefined` = wczytuję.
 */
export function useRecipeSummaries(): RecipeSummary[] | undefined {
  const { recipes, products } = useServices();
  const data = useLiveQuery(async () => {
    const [recipeList, ingredients, productList] = await Promise.all([
      recipes.list(),
      recipes.listAllIngredients(),
      // Zarchiwizowane produkty nadal liczą się do makro przepisów, które ich używają.
      products.list({ includeArchived: true }),
    ]);
    return { recipeList, ingredients, productList };
  }, [recipes, products]);

  return useMemo(
    () => data && summarizeRecipes(data.recipeList, data.ingredients, data.productList),
    [data],
  );
}
