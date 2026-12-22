import { describe, expect, it } from 'vitest';
import { aMovement, anIngredient, aProduct, aRecipe } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { archiveProduct, restoreProduct } from './archive-product';

async function setup() {
  const services = createTestServices();
  await services.products.saveMany([
    aProduct({ id: 'kurczak', name: 'Pierś z kurczaka' }),
    aProduct({ id: 'tofu', name: 'Tofu' }),
  ]);
  await services.recipes.saveMany([
    aRecipe({ id: 'butter', name: 'Butter chicken' }),
    aRecipe({ id: 'stary', name: 'Stary przepis', archivedAt: 1 }),
  ]);
  await services.recipes.replaceIngredients('butter', [
    anIngredient({ recipeId: 'butter', productId: 'kurczak' }),
  ]);
  await services.recipes.replaceIngredients('stary', [
    anIngredient({ recipeId: 'stary', productId: 'tofu' }),
  ]);
  return services;
}

describe('archiveProduct (US-2.3)', () => {
  it('produkt w aktywnym przepisie: archiwizacja zablokowana z listą przepisów', async () => {
    const services = await setup();

    expect(await archiveProduct(services, { productId: 'kurczak' })).toEqual({
      ok: false,
      error: { code: 'PRODUCT_IN_USE', message: 'Produkt jest w przepisach: Butter chicken' },
    });
    expect((await services.products.getById('kurczak'))?.archivedAt).toBeUndefined();
  });

  it('nieużywany w aktywnych przepisach: znika z list, historia ruchów zostaje', async () => {
    const services = await setup();
    await services.stockMovements.append([aMovement({ productId: 'tofu', delta: 200 })]);

    const result = await archiveProduct(services, { productId: 'tofu' });

    expect(result.ok && result.value.archivedAt).toBe(services.clock.now());
    expect((await services.products.list()).map((p) => p.id)).toEqual(['kurczak']);
    expect(await services.stockMovements.listByProduct('tofu')).toHaveLength(1);
  });

  it('przywrócenie zdejmuje datę archiwizacji', async () => {
    const services = await setup();
    await archiveProduct(services, { productId: 'tofu' });

    const restored = await restoreProduct(services, { productId: 'tofu' });

    expect(restored.ok && restored.value).not.toHaveProperty('archivedAt');
    expect(await services.products.list()).toHaveLength(2);
    expect(await restoreProduct(services, { productId: 'brak' })).toMatchObject({
      ok: false,
      error: { code: 'PRODUCT_NOT_FOUND' },
    });
  });
});
