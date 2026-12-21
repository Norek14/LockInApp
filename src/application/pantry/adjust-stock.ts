import { z } from 'zod';
import type { Id, StockMovement } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';
import { postStockChanges } from './stock-ledger';

export const MAX_STOCK = 1_000_000;

/** Ilość wpisana w polu (jednostka bazowa, liczba całkowita). */
export const stockQuantitySchema = z
  .string()
  .trim()
  .min(1, 'Wpisz ilość')
  .regex(/^\d+$/, 'Wpisz liczbę całkowitą')
  .transform(Number)
  .pipe(z.number().max(MAX_STOCK, 'Za duża ilość'));

export const PRODUCT_NOT_FOUND = 'Nie znaleziono produktu';
export const STAPLE_NOT_COUNTED = 'Produktu „zawsze w domu” nie liczymy — użyj „Kończy się”';

export interface AdjustStockInput {
  readonly productId: Id;
  /** Nowy stan jako tekst z pola (np. „10”). */
  readonly quantity: string;
}

/**
 * Ustawia stan produktu (US-4.2): ruch ADJUST o różnicę + aktualizacja stanu w jednej
 * transakcji. Brak zmiany = brak ruchu.
 */
export async function adjustStock(
  services: Pick<
    AppServices,
    'products' | 'pantryStock' | 'stockMovements' | 'ids' | 'clock' | 'unitOfWork'
  >,
  input: AdjustStockInput,
): Promise<Result<StockMovement | undefined, DomainError>> {
  const parsed = stockQuantitySchema.safeParse(input.quantity);
  if (!parsed.success) {
    return err({ code: 'STOCK_INVALID', message: parsed.error.issues[0]?.message ?? 'Błąd' });
  }
  const quantity = parsed.data;
  return services.unitOfWork.run(async () => {
    const product = await services.products.getById(input.productId);
    if (!product) return err({ code: 'PRODUCT_NOT_FOUND', message: PRODUCT_NOT_FOUND });
    if (product.isStaple) return err({ code: 'STAPLE_NOT_COUNTED', message: STAPLE_NOT_COUNTED });
    const current = (await services.pantryStock.get(product.id))?.quantity ?? 0;
    const [movement] = await postStockChanges(services, [
      { productId: product.id, delta: quantity - current, reason: 'ADJUST' },
    ]);
    return ok(movement);
  });
}
