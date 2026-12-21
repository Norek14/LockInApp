import type { Id } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';
import { PRODUCT_NOT_FOUND } from './adjust-stock';

export const ONLY_STAPLES_RUN_LOW = '„Kończy się” dotyczy tylko produktów „zawsze w domu”';

/**
 * Włącza/wyłącza „Kończy się” produktu „zawsze w domu” (US-4.3). To nie ruch magazynowy —
 * ilości staple nie liczymy, zmienia się tylko flaga w `pantryStock`.
 */
export async function setLowFlag(
  services: Pick<AppServices, 'products' | 'pantryStock' | 'clock' | 'unitOfWork'>,
  input: { readonly productId: Id; readonly low: boolean },
): Promise<Result<void, DomainError>> {
  return services.unitOfWork.run(async () => {
    const product = await services.products.getById(input.productId);
    if (!product) return err({ code: 'PRODUCT_NOT_FOUND', message: PRODUCT_NOT_FOUND });
    if (!product.isStaple) {
      return err({ code: 'NOT_A_STAPLE', message: ONLY_STAPLES_RUN_LOW });
    }
    const current = await services.pantryStock.get(product.id);
    await services.pantryStock.save({
      productId: product.id,
      quantity: current?.quantity ?? 0,
      lowFlag: input.low,
      updatedAt: services.clock.now(),
    });
    return ok(undefined);
  });
}
