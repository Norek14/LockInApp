import type { Id, StockMovement, StockMovementReason } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';
import { postStockChanges, type StockChange } from './stock-ledger';

type LedgerServices = Pick<AppServices, 'pantryStock' | 'stockMovements' | 'ids' | 'clock'>;

export interface RevertedBatch {
  /** Paczka miała jakiekolwiek ruchy (pusta = operacja nie ruszała stanu). */
  readonly existed: boolean;
  /** Dopisane ruchy odwrotne; puste, gdy paczka była już cofnięta. */
  readonly movements: StockMovement[];
}

/**
 * Cofa paczkę ruchów (US-5.3): dla każdej pary produkt + powód + odwołanie dopisuje ruch
 * odwrotny do jej salda, w tym samym `batchId`. Idempotentne — po cofnięciu saldo paczki
 * jest zerowe, więc drugie wywołanie nic nie dopisuje. Gdy część stanu zeszła w międzyczasie,
 * stan nie spada poniżej zera (korekta ADJUST w tej samej paczce).
 * Wołać wewnątrz `unitOfWork.run`.
 */
export async function revertStockBatch(
  services: LedgerServices,
  batchId: Id,
): Promise<RevertedBatch> {
  const batch = await services.stockMovements.listByBatch(batchId);
  const net = new Map<
    string,
    { productId: Id; reason: StockMovementReason; refId?: Id; delta: number }
  >();
  for (const m of batch) {
    // Korekty dopisane przy cofaniu (refId = batchId) nie należą do cofanej operacji.
    if (m.refId === batchId) continue;
    const key = `${m.productId}|${m.reason}|${m.refId ?? ''}`;
    const entry = net.get(key) ?? {
      productId: m.productId,
      reason: m.reason,
      ...(m.refId !== undefined && { refId: m.refId }),
      delta: 0,
    };
    net.set(key, { ...entry, delta: entry.delta + m.delta });
  }
  const changes: StockChange[] = [...net.values()]
    .filter((e) => e.delta !== 0)
    .map(({ delta, ...rest }) => ({ ...rest, delta: -delta }));

  // Stan po cofnięciu nie może być ujemny (np. cofany zakup już częściowo zjedzony).
  const byProduct = new Map<Id, number>();
  for (const c of changes) byProduct.set(c.productId, (byProduct.get(c.productId) ?? 0) + c.delta);
  for (const [productId, delta] of byProduct) {
    const available = Math.max(0, (await services.pantryStock.get(productId))?.quantity ?? 0);
    if (available + delta < 0) {
      changes.push({ productId, delta: -(available + delta), reason: 'ADJUST', refId: batchId });
    }
  }
  return {
    existed: batch.length > 0,
    movements: await postStockChanges(services, changes, { batchId }),
  };
}

/** „Cofnij” po operacji, która zmienia tylko stan spiżarni (zjedzenie, korekta stanu). */
export async function undoStockOperation(
  services: LedgerServices & Pick<AppServices, 'unitOfWork'>,
  { batchId }: { readonly batchId: Id },
): Promise<Result<StockMovement[], DomainError>> {
  return services.unitOfWork.run(async () => {
    const reverted = await revertStockBatch(services, batchId);
    if (!reverted.existed) {
      return err({ code: 'UNDO_NOT_FOUND', message: 'Nie ma czego cofnąć' });
    }
    return ok(reverted.movements);
  });
}
