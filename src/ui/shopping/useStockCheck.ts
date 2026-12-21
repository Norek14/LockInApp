import { useLiveQuery } from 'dexie-react-hooks';
import type { IsoDate } from '../../domain/model';
import { stockCheckItems, type StockCheckItem } from '../../domain/shopping';
import { useServices } from '../services/services-context';

/** Produkty do kontroli przed zakupami dla tygodnia (US-4.4); `undefined` = wczytuję. */
export function useStockCheckItems(weekStart: IsoDate): StockCheckItem[] | undefined {
  const services = useServices();
  return useLiveQuery(async () => {
    const plan = await services.weekPlans.getByWeekStart(weekStart);
    if (!plan) return [];
    const [items, ingredients, products, stocks] = await Promise.all([
      services.weekPlans.listItems(plan.id),
      services.recipes.listAllIngredients(),
      services.products.list({ includeArchived: true }),
      services.pantryStock.list(),
    ]);
    return stockCheckItems({ items, ingredients, products, stocks });
  }, [services, weekStart]);
}
