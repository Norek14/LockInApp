import type { Id, StockMovement, StockMovementReason } from '../../domain/model';
import type { AppServices } from '../services';

export interface StockChange {
  readonly productId: Id;
  /** Zmiana w jednostce bazowej (int, ≠ 0). */
  readonly delta: number;
  readonly reason: StockMovementReason;
  readonly refId?: Id;
}

/**
 * Dopisuje ruchy jednej operacji (wspólny `batchId`) i aktualizuje `pantryStock` tak, by stan
 * był równy sumie ruchów. Wołać wewnątrz `unitOfWork.run`.
 */
export async function postStockChanges(
  services: Pick<AppServices, 'pantryStock' | 'stockMovements' | 'ids' | 'clock'>,
  changes: readonly StockChange[],
  /** Cofnięcie dopisuje ruchy odwrotne do batcha operacji, którą cofa. */
  options: { readonly batchId?: Id } = {},
): Promise<StockMovement[]> {
  const batchId = options.batchId ?? services.ids.next();
  const now = services.clock.now();
  const movements = changes
    .filter((c) => c.delta !== 0)
    .map((c): StockMovement => ({
      id: services.ids.next(),
      productId: c.productId,
      delta: c.delta,
      reason: c.reason,
      ...(c.refId !== undefined && { refId: c.refId }),
      batchId,
      createdAt: now,
    }));
  if (movements.length === 0) return [];
  await services.stockMovements.append(movements);
  for (const m of movements) {
    const current = await services.pantryStock.get(m.productId);
    await services.pantryStock.save({
      productId: m.productId,
      quantity: (current?.quantity ?? 0) + m.delta,
      lowFlag: current?.lowFlag ?? false,
      updatedAt: now,
    });
  }
  return movements;
}
