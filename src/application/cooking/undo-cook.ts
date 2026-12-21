import type { Id, WeekPlanItem } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import { revertStockBatch } from '../pantry/revert-batch';
import type { AppServices } from '../services';

export interface UndoCookCommand {
  readonly weekPlanId: Id;
  readonly recipeId: Id;
  readonly portions: number;
  /** Paczka ruchów z „Ugotowałem”; `undefined`, gdy przepis miał tylko produkty „zawsze w domu”. */
  readonly batchId: Id | undefined;
}

/**
 * „Cofnij” po „Ugotowałem N porcji” (US-5.3): ruchy odwrotne w tym samym batchu i
 * `portionsDone` z powrotem — w jednej transakcji. Już cofnięta paczka nie zmniejsza
 * `portionsDone` drugi raz.
 */
export async function undoCook(
  services: Pick<
    AppServices,
    'weekPlans' | 'pantryStock' | 'stockMovements' | 'ids' | 'clock' | 'unitOfWork'
  >,
  { weekPlanId, recipeId, portions, batchId }: UndoCookCommand,
): Promise<Result<WeekPlanItem, DomainError>> {
  return services.unitOfWork.run(async () => {
    const plan = await services.weekPlans.getById(weekPlanId);
    const item =
      plan && (await services.weekPlans.listItems(plan.id)).find((i) => i.recipeId === recipeId);
    if (!plan || !item) {
      return err({ code: 'COOK_NOT_PLANNED', message: 'Tego przepisu nie ma w planie' });
    }
    if (batchId !== undefined) {
      const reverted = await revertStockBatch(services, batchId);
      if (reverted.existed && reverted.movements.length === 0) return ok(item);
    }
    const undone: WeekPlanItem = {
      ...item,
      portionsDone: Math.max(0, item.portionsDone - portions),
    };
    await services.weekPlans.saveItem(undone);
    await services.weekPlans.save({ ...plan, updatedAt: services.clock.now() });
    return ok(undone);
  });
}
