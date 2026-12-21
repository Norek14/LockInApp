import type { Id, ShoppingCheck, StockMovement } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import { postStockChanges, type StockChange } from '../pantry/stock-ledger';
import type { AppServices } from '../services';

export interface TogglePurchasedCommand {
  readonly weekPlanId: Id;
  readonly productId: Id;
  readonly checked: boolean;
  /** Liczba opakowań z listy w chwili odhaczenia. */
  readonly packages: number;
}

export interface Toggled {
  readonly check: ShoppingCheck;
  readonly movements: StockMovement[];
}

type Services = Pick<
  AppServices,
  | 'weekPlans'
  | 'shoppingChecks'
  | 'products'
  | 'pantryStock'
  | 'stockMovements'
  | 'ids'
  | 'clock'
  | 'unitOfWork'
>;

/**
 * „Kupione” (US-7.2): odhaczenie zapisuje `shoppingCheck` i ruch PURCHASE (opakowania ×
 * wielkość opakowania) w jednej transakcji; staple zamiast ilości gasi „kończy się”.
 * Odznaczenie cofa zakup ruchem odwrotnym w tym samym `batchId` (stan nie spada poniżej 0).
 */
export async function togglePurchased(
  services: Services,
  { weekPlanId, productId, checked, packages }: TogglePurchasedCommand,
): Promise<Result<Toggled, DomainError>> {
  if (!Number.isInteger(packages) || packages < 1) {
    return err({ code: 'SHOPPING_INVALID_PACKAGES', message: 'Liczba opakowań musi być ≥ 1' });
  }
  return services.unitOfWork.run(async () => {
    if (!(await services.weekPlans.getById(weekPlanId))) {
      return err({ code: 'PLAN_NOT_FOUND', message: 'Nie znaleziono planu tygodnia' });
    }
    const product = await services.products.getById(productId);
    if (!product) return err({ code: 'PRODUCT_NOT_FOUND', message: 'Nie znaleziono produktu' });
    const existing = (await services.shoppingChecks.listByPlan(weekPlanId)).find(
      (c) => c.productId === productId,
    );
    if ((existing?.checkedAt !== undefined) === checked) {
      // Już w tym stanie (np. podwójne stuknięcie) — nic nie księgujemy drugi raz.
      return ok({ check: existing ?? newCheck(), movements: [] });
    }
    const check: ShoppingCheck = {
      id: existing?.id ?? services.ids.next(),
      weekPlanId,
      productId,
      packages: checked ? packages : (existing?.packages ?? packages),
      // Ręczne pozycje i zmieniona liczba opakowań (US-7.3) przeżywają odhaczanie.
      ...(existing?.packagesEdited && { packagesEdited: true }),
      ...(existing?.manual && { manual: true }),
      ...(checked && { checkedAt: services.clock.now() }),
    };
    await services.shoppingChecks.save(check);

    if (product.isStaple) {
      const stock = await services.pantryStock.get(productId);
      await services.pantryStock.save({
        productId,
        quantity: stock?.quantity ?? 0,
        lowFlag: !checked,
        updatedAt: services.clock.now(),
      });
      return ok({ check, movements: [] });
    }

    if (checked) {
      const movements = await postStockChanges(services, [
        { productId, delta: packages * product.packageSize, reason: 'PURCHASE', refId: check.id },
      ]);
      return ok({ check, movements });
    }
    return ok({ check, movements: await revertPurchase(services, productId, check.id) });

    function newCheck(): ShoppingCheck {
      return { id: services.ids.next(), weekPlanId, productId, packages };
    }
  });
}

/** Ruch odwrotny do zakupów tej pozycji (netto), w batchu ostatniego zakupu. */
async function revertPurchase(services: Services, productId: Id, checkId: Id) {
  const purchases = (await services.stockMovements.listByProduct(productId)).filter(
    (m) => m.refId === checkId && m.reason === 'PURCHASE',
  );
  const net = purchases.reduce((sum, m) => sum + m.delta, 0);
  const last = purchases.findLast((m) => m.delta > 0);
  if (net <= 0 || !last) return [];
  const available = Math.max(0, (await services.pantryStock.get(productId))?.quantity ?? 0);
  const changes: StockChange[] = [
    { productId, delta: -net, reason: 'PURCHASE', refId: checkId },
    // Część zakupu mogła już zejść (gotowanie) — nie schodzimy poniżej zera.
    ...(net > available
      ? [{ productId, delta: net - available, reason: 'ADJUST' as const, refId: checkId }]
      : []),
  ];
  return postStockChanges(services, changes, { batchId: last.batchId });
}
