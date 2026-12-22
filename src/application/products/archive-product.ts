import type { Id, Product, Recipe } from '../../domain/model';
import { unarchived } from '../../domain/shared/archive';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';

type Services = Pick<AppServices, 'products' | 'recipes' | 'clock' | 'unitOfWork'>;

const NOT_FOUND: DomainError = { code: 'PRODUCT_NOT_FOUND', message: 'Nie znaleziono produktu' };

/** Aktywne przepisy, w których produkt jest składnikiem — blokują archiwizację (US-2.3). */
export async function activeRecipesUsing(
  services: Pick<AppServices, 'recipes'>,
  productId: Id,
): Promise<Recipe[]> {
  const [recipes, ingredients] = await Promise.all([
    services.recipes.list(),
    services.recipes.listAllIngredients(),
  ]);
  const using = new Set(
    ingredients.filter((i) => i.productId === productId).map((i) => i.recipeId),
  );
  return recipes.filter((r) => using.has(r.id));
}

/**
 * Ukrycie produktu, którego już nie kupuję (US-2.3): znika z list i wyboru składników,
 * ruchy w historii zostają. Zablokowane, dopóki używa go aktywny przepis.
 */
export async function archiveProduct(
  services: Services,
  { productId }: { readonly productId: Id },
): Promise<Result<Product, DomainError>> {
  return services.unitOfWork.run(async () => {
    const product = await services.products.getById(productId);
    if (!product) return err(NOT_FOUND);
    if (product.archivedAt !== undefined) return ok(product);
    const blockers = await activeRecipesUsing(services, productId);
    if (blockers.length > 0) {
      return err({
        code: 'PRODUCT_IN_USE',
        message: `Produkt jest w przepisach: ${blockers.map((r) => r.name).join(', ')}`,
      });
    }
    const archived: Product = { ...product, archivedAt: services.clock.now() };
    await services.products.save(archived);
    return ok(archived);
  });
}

/** Przywrócenie zarchiwizowanego produktu z widoku „Archiwum”. */
export async function restoreProduct(
  services: Pick<AppServices, 'products' | 'unitOfWork'>,
  { productId }: { readonly productId: Id },
): Promise<Result<Product, DomainError>> {
  return services.unitOfWork.run(async () => {
    const product = await services.products.getById(productId);
    if (!product) return err(NOT_FOUND);
    const restored = unarchived(product);
    await services.products.save(restored);
    return ok(restored);
  });
}
