import type { Id, ShoppingCheck } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';

export interface ToggleCheckCommand {
  readonly weekPlanId: Id;
  readonly productId: Id;
  readonly checked: boolean;
  /** Liczba opakowań z listy w chwili odhaczenia. */
  readonly packages: number;
}

/**
 * Odhacza/odznacza pozycję listy zakupów (US-7.1). Odhaczenie zapamiętuje liczbę opakowań;
 * zwiększenie stanu (ruch PURCHASE) dochodzi w US-7.2.
 */
export async function toggleShoppingCheck(
  services: Pick<AppServices, 'weekPlans' | 'shoppingChecks' | 'ids' | 'clock' | 'unitOfWork'>,
  { weekPlanId, productId, checked, packages }: ToggleCheckCommand,
): Promise<Result<ShoppingCheck, DomainError>> {
  if (!Number.isInteger(packages) || packages < 1) {
    return err({ code: 'SHOPPING_INVALID_PACKAGES', message: 'Liczba opakowań musi być ≥ 1' });
  }
  return services.unitOfWork.run(async () => {
    if (!(await services.weekPlans.getById(weekPlanId))) {
      return err({ code: 'PLAN_NOT_FOUND', message: 'Nie znaleziono planu tygodnia' });
    }
    const existing = (await services.shoppingChecks.listByPlan(weekPlanId)).find(
      (c) => c.productId === productId,
    );
    const check: ShoppingCheck = {
      id: existing?.id ?? services.ids.next(),
      weekPlanId,
      productId,
      packages: checked ? packages : (existing?.packages ?? packages),
      ...(checked && { checkedAt: services.clock.now() }),
    };
    await services.shoppingChecks.save(check);
    return ok(check);
  });
}
