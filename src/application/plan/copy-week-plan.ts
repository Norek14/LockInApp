import type { Id, WeekPlanItem } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import { addDays } from '../../domain/week';
import type { AppServices } from '../services';

export interface CopiedWeekPlan {
  readonly items: WeekPlanItem[];
  /** Nazwy pominiętych przepisów (zarchiwizowane albo usunięte). */
  readonly skipped: string[];
}

/**
 * „Kopiuj poprzedni tydzień” (US-6.4): pozycje planu z poprzedniego tygodnia trafiają do
 * pustego planu z wyzerowaną liczbą ugotowanych porcji; zarchiwizowane przepisy są pomijane.
 */
export async function copyPreviousWeekPlan(
  services: Pick<AppServices, 'weekPlans' | 'recipes' | 'unitOfWork' | 'ids' | 'clock'>,
  { weekPlanId }: { readonly weekPlanId: Id },
): Promise<Result<CopiedWeekPlan, DomainError>> {
  const { weekPlans, recipes, ids, clock } = services;
  return services.unitOfWork.run(async () => {
    const plan = await weekPlans.getById(weekPlanId);
    if (!plan) return err({ code: 'PLAN_NOT_FOUND', message: 'Nie znaleziono planu tygodnia' });
    if ((await weekPlans.listItems(plan.id)).length > 0) {
      return err({ code: 'PLAN_NOT_EMPTY', message: 'Kopiować można tylko do pustego planu' });
    }
    const previous = await weekPlans.getByWeekStart(addDays(plan.weekStart, -7));
    const source = previous ? await weekPlans.listItems(previous.id) : [];
    if (source.length === 0) {
      return err({ code: 'PLAN_NO_PREVIOUS', message: 'Poprzedni tydzień nie ma planu' });
    }

    const items: WeekPlanItem[] = [];
    const skipped: string[] = [];
    for (const item of source) {
      const recipe = await recipes.getById(item.recipeId);
      if (!recipe || recipe.archivedAt !== undefined) {
        skipped.push(recipe?.name ?? 'Usunięty przepis');
        continue;
      }
      const copy: WeekPlanItem = {
        id: ids.next(),
        weekPlanId: plan.id,
        recipeId: item.recipeId,
        portions: item.portions,
        portionsDone: 0,
      };
      await weekPlans.saveItem(copy);
      items.push(copy);
    }
    if (items.length > 0) await weekPlans.save({ ...plan, updatedAt: clock.now() });
    return ok({ items, skipped: skipped.sort((a, b) => a.localeCompare(b, 'pl')) });
  });
}
