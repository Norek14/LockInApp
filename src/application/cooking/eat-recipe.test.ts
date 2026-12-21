import { describe, expect, it } from 'vitest';
import { adjustStock } from '../pantry/adjust-stock';
import { getOrCreateWeekPlan, setPlanItemPortions } from '../plan/week-plan';
import { aProduct, aRecipe, anIngredient } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { eatRecipe } from './eat-recipe';

async function setup() {
  const services = createTestServices();
  await services.products.saveMany([
    aProduct({ id: 'jajka', baseUnit: 'szt' }),
    aProduct({ id: 'szynka' }),
    aProduct({ id: 'sol', isStaple: true }),
  ]);
  await services.recipes.save(aRecipe({ id: 'omlet', name: 'Omlet z szynką' }));
  await services.recipes.replaceIngredients('omlet', [
    anIngredient({ recipeId: 'omlet', productId: 'jajka', quantity: 3 }),
    anIngredient({ recipeId: 'omlet', productId: 'szynka', quantity: 50 }),
    anIngredient({ recipeId: 'omlet', productId: 'sol', quantity: 1 }),
  ]);
  await adjustStock(services, { productId: 'jajka', quantity: '10' });
  await adjustStock(services, { productId: 'szynka', quantity: '200' });
  return services;
}

describe('eatRecipe', () => {
  it('„Omlet z szynką” × 1: składniki schodzą z powodem EAT, plan bez zmian', async () => {
    const services = await setup();
    const plan = await getOrCreateWeekPlan(services, '2026-12-21');
    if (!plan.ok) throw new Error(plan.error.message);
    await setPlanItemPortions(services, {
      weekPlanId: plan.value.id,
      recipeId: 'omlet',
      portions: 2,
    });

    const result = await eatRecipe(services, { recipeId: 'omlet', portions: 1 });

    if (!result.ok) throw new Error(result.error.message);
    expect(result.value.map((m) => [m.productId, m.delta, m.reason, m.refId])).toEqual([
      ['jajka', -3, 'EAT', 'omlet'],
      ['szynka', -50, 'EAT', 'omlet'],
    ]);
    expect(new Set(result.value.map((m) => m.batchId)).size).toBe(1);
    expect(await services.pantryStock.get('jajka')).toMatchObject({ quantity: 7 });
    expect(await services.pantryStock.get('szynka')).toMatchObject({ quantity: 150 });
    expect(await services.stockMovements.listByProduct('sol')).toEqual([]);
    expect(await services.weekPlans.listItems(plan.value.id)).toMatchObject([
      { recipeId: 'omlet', portions: 2, portionsDone: 0 },
    ]);
  });

  it('odrzuca złą liczbę porcji i nieznany przepis bez zmian w spiżarni', async () => {
    const services = await setup();
    const zero = await eatRecipe(services, { recipeId: 'omlet', portions: 0 });
    expect(zero.ok ? undefined : zero.error.message).toBe('Liczba porcji musi być od 1 do 20');
    const missing = await eatRecipe(services, { recipeId: 'brak', portions: 1 });
    expect(missing.ok ? undefined : missing.error.code).toBe('RECIPE_NOT_FOUND');
    expect(await services.pantryStock.get('jajka')).toMatchObject({ quantity: 10 });
  });
});
