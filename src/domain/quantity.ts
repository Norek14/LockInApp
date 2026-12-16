import type { DomainError } from './shared/domain-error';
import { err, ok, type Result } from './shared/result';

/** Ilość w jednostce bazowej produktu (g, ml lub szt.) — zawsze nieujemna liczba całkowita. */
export type BaseQuantity = number & { readonly __brand: 'BaseQuantity' };

export function toBaseQuantity(value: number): Result<BaseQuantity, DomainError> {
  if (!Number.isSafeInteger(value) || value < 0) {
    return err({
      code: 'INVALID_QUANTITY',
      message: `Ilość musi być nieujemną liczbą całkowitą, otrzymano ${String(value)}`,
    });
  }
  return ok(value as BaseQuantity);
}

export function sumQuantities(values: readonly BaseQuantity[]): BaseQuantity {
  return values.reduce<number>((acc, v) => acc + v, 0) as BaseQuantity;
}
