import type { Id, StockMovement, WeekPlanItem } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { portionsText } from '../../domain/shared/plural';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';
import { consumeRecipe, type ConsumeServices } from './consume-recipe';

export interface CookPlanItemCommand {
  readonly weekPlanId: Id;
  readonly recipeId: Id;
  readonly portions: number;
}

export interface Cooked {
  readonly item: WeekPlanItem;
  /** Ruchy jednego batcha (COOK + ewentualne ADJUST do zera). */
  readonly movements: StockMovement[];
}

/**
 * „Ugotowałem N porcji” (US-5.1): ruchy COOK, stan spiżarni i `portionsDone` pozycji planu
 * w jednej transakcji. Nie da się ugotować więcej, niż zostało w planie.
 */
export async function cookPlanItem(
  services: ConsumeServices & Pick<AppServices, 'weekPlans' | 'unitOfWork'>,
  { weekPlanId, recipeId, portions }: CookPlanItemCommand,
): Promise<Result<Cooked, DomainError>> {
  return services.unitOfWork.run(async () => {
    const plan = await services.weekPlans.getById(weekPlanId);
    const item =
      plan && (await services.weekPlans.listItems(plan.id)).find((i) => i.recipeId === recipeId);
    if (!plan || !item) {
      return err({ code: 'COOK_NOT_PLANNED', message: 'Tego przepisu nie ma w planie' });
    }
    const remaining = item.portions - item.portionsDone;
    if (!Number.isInteger(portions) || portions < 1 || portions > remaining) {
      return err({
        code: 'COOK_INVALID_PORTIONS',
        message:
          remaining === 0
            ? 'Wszystkie porcje są już ugotowane'
            : `Do ugotowania zostało: ${portionsText(remaining)}`,
      });
    }
    const movements = await consumeRecipe(services, {
      recipeId,
      portions,
      reason: 'COOK',
      refId: item.id,
    });
    const cooked: WeekPlanItem = { ...item, portionsDone: item.portionsDone + portions };
    await services.weekPlans.saveItem(cooked);
    await services.weekPlans.save({ ...plan, updatedAt: services.clock.now() });
    return ok({ item: cooked, movements });
  });
}
