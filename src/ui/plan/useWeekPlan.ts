import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { getOrCreateWeekPlan } from '../../application/plan/week-plan';
import type { IsoDate, Recipe, WeekPlan, WeekPlanItem } from '../../domain/model';
import { summarizeRecipes, type RecipeSummary } from '../../domain/recipe-summary';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';

export interface PlanEntry {
  readonly item: WeekPlanItem;
  /** `undefined` = przepis usunięty z bazy (nie powinno się zdarzać — archiwizujemy). */
  readonly recipe: Recipe | undefined;
  readonly summary: RecipeSummary | undefined;
}

export interface WeekPlanView {
  readonly plan: WeekPlan;
  readonly entries: readonly PlanEntry[];
}

/**
 * Plan tygodnia z przepisami i makro porcji. Otwarcie tygodnia tworzy pusty plan (US-6.1).
 * `undefined` = wczytuję / tworzę plan.
 */
export function useWeekPlan(weekStart: IsoDate): WeekPlanView | undefined {
  const services = useServices();
  const toast = useToast();

  useEffect(() => {
    void getOrCreateWeekPlan(services, weekStart).then((result) => {
      if (!result.ok) toast.showError(result.error);
    });
  }, [services, toast, weekStart]);

  return useLiveQuery(async () => {
    const plan = await services.weekPlans.getByWeekStart(weekStart);
    if (!plan) return undefined;
    const items = await services.weekPlans.listItems(plan.id);
    const [found, ingredients, products] = await Promise.all([
      Promise.all(items.map((item) => services.recipes.getById(item.recipeId))),
      services.recipes.listAllIngredients(),
      // Zarchiwizowane produkty i przepisy dalej liczą się w planie, który ich używa.
      services.products.list({ includeArchived: true }),
    ]);
    const recipes = found.filter((recipe) => recipe !== undefined);
    const summaries = new Map(
      summarizeRecipes(recipes, ingredients, products).map((s) => [s.recipe.id, s]),
    );
    const entries = items.map((item) => ({
      item,
      recipe: summaries.get(item.recipeId)?.recipe,
      summary: summaries.get(item.recipeId),
    }));
    return { plan, entries };
  }, [services, weekStart]);
}
