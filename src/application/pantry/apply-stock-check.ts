import type { Id, StockMovement } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';
import { MAX_STOCK, PRODUCT_NOT_FOUND, STAPLE_NOT_COUNTED } from './adjust-stock';
import { postStockChanges, type StockChange } from './stock-ledger';

export interface StockCount {
  readonly productId: Id;
  /** Faktyczna ilość w jednostce bazowej. */
  readonly quantity: number;
}

export interface StockCheckResult {
  /** Korekty ADJUST jednej paczki (puste, gdy wszystko się zgadzało). */
  readonly movements: StockMovement[];
}

/**
 * Zakończenie „Kontroli przed zakupami” (US-4.4): różnice między faktycznym a zapisanym
 * stanem jako ruchy ADJUST w jednym `batchId` oraz data kontroli — w jednej transakcji.
 * Produkty potwierdzone („Zgadza się”) przekazujemy z bieżącą ilością albo pomijamy.
 */
export async function applyStockCheck(
  services: Pick<
    AppServices,
    'products' | 'pantryStock' | 'stockMovements' | 'settings' | 'ids' | 'clock' | 'unitOfWork'
  >,
  { counts }: { readonly counts: readonly StockCount[] },
): Promise<Result<StockCheckResult, DomainError>> {
  const invalid = counts.find(
    (c) => !Number.isInteger(c.quantity) || c.quantity < 0 || c.quantity > MAX_STOCK,
  );
  if (invalid) {
    return err({ code: 'STOCK_INVALID', message: 'Ilość musi być liczbą całkowitą od 0' });
  }
  return services.unitOfWork.run(async () => {
    const changes: StockChange[] = [];
    for (const { productId, quantity } of counts) {
      const product = await services.products.getById(productId);
      if (!product) return err({ code: 'PRODUCT_NOT_FOUND', message: PRODUCT_NOT_FOUND });
      if (product.isStaple) return err({ code: 'STAPLE_NOT_COUNTED', message: STAPLE_NOT_COUNTED });
      const current = Math.max(0, (await services.pantryStock.get(productId))?.quantity ?? 0);
      changes.push({ productId, delta: quantity - current, reason: 'ADJUST' });
    }
    const movements = await postStockChanges(services, changes);
    await services.settings.set('lastStockCheckAt', services.clock.now());
    return ok({ movements });
  });
}
