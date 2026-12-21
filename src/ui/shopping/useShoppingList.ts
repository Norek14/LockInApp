import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { getOrCreateWeekPlan } from '../../application/plan/week-plan';
import type { IsoDate, WeekPlan } from '../../domain/model';
import { shoppingList, type ShoppingSection } from '../../domain/shopping';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';

export interface ShoppingView {
  readonly plan: WeekPlan;
  /** Przepisów w planie z porcjami do ugotowania. */
  readonly plannedRecipes: number;
  readonly sections: readonly ShoppingSection[];
}

/** Lista zakupów tygodnia liczona w locie z planu, stanu i odhaczeń (US-7.1). */
export function useShoppingList(weekStart: IsoDate): ShoppingView | undefined {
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
    const [items, ingredients, products, stocks, checks] = await Promise.all([
      services.weekPlans.listItems(plan.id),
      services.recipes.listAllIngredients(),
      // Zarchiwizowane produkty dalej są potrzebne przepisom z planu.
      services.products.list({ includeArchived: true }),
      services.pantryStock.list(),
      services.shoppingChecks.listByPlan(plan.id),
    ]);
    return {
      plan,
      plannedRecipes: items.filter((i) => i.portions > i.portionsDone).length,
      sections: shoppingList({ items, ingredients, products, stocks, checks }),
    };
  }, [services, weekStart]);
}
