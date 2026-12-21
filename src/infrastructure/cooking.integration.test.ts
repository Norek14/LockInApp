import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cookPlanItem } from '../application/cooking/cook-plan-item';
import { adjustStock } from '../application/pantry/adjust-stock';
import { getOrCreateWeekPlan, setPlanItemPortions } from '../application/plan/week-plan';
import { aProduct, aRecipe, anIngredient } from '../application/testing/fixtures';
import { createDexieRepositories } from './db/dexie-repositories';
import { LockInDb } from './db/lockin-db';
import { systemClock, uuidV7Generator } from './system';

let n = 0;
let db: LockInDb;
let services: ReturnType<typeof createServices>;

function createServices(database: LockInDb) {
  return { ...createDexieRepositories(database), ids: uuidV7Generator, clock: systemClock };
}

beforeEach(async () => {
  db = new LockInDb(`lockin-cooking-${String(++n)}`);
  services = createServices(db);
  await services.products.saveMany([aProduct({ id: 'kurczak' }), aProduct({ id: 'ryz' })]);
  await services.recipes.save(aRecipe({ id: 'butter' }));
  await services.recipes.replaceIngredients('butter', [
    anIngredient({ recipeId: 'butter', productId: 'kurczak', quantity: 200 }),
    anIngredient({ recipeId: 'butter', productId: 'ryz', quantity: 100 }),
  ]);
  await adjustStock(services, { productId: 'kurczak', quantity: '1000' });
});

afterEach(async () => {
  db.close();
  await db.delete();
});

async function planButter() {
  const plan = await getOrCreateWeekPlan(services, '2026-12-21');
  if (!plan.ok) throw new Error(plan.error.message);
  await setPlanItemPortions(services, {
    weekPlanId: plan.value.id,
    recipeId: 'butter',
    portions: 4,
  });
  return plan.value.id;
}

describe('cookPlanItem na Dexie', () => {
  it('ruchy, stan i portionsDone zapisane razem; stan = suma ruchów', async () => {
    const weekPlanId = await planButter();
    const result = await cookPlanItem(services, { weekPlanId, recipeId: 'butter', portions: 4 });

    expect(result.ok).toBe(true);
    expect(await db.pantryStock.get('kurczak')).toMatchObject({ quantity: 200 });
    expect(await db.pantryStock.get('ryz')).toMatchObject({ quantity: 0 });
    expect((await db.weekPlanItems.toArray())[0]?.portionsDone).toBe(4);
    for (const productId of ['kurczak', 'ryz']) {
      const movements = await db.stockMovements.where({ productId }).toArray();
      const stock = (await db.pantryStock.get(productId))?.quantity;
      expect(movements.reduce((sum, m) => sum + m.delta, 0)).toBe(stock);
    }
  });

  it('błąd w trakcie wycofuje całą operację', async () => {
    const weekPlanId = await planButter();
    const failing = {
      ...services,
      weekPlans: {
        ...services.weekPlans,
        saveItem: () => Promise.reject(new Error('dysk pełny')),
      },
    };

    await expect(
      cookPlanItem(failing, { weekPlanId, recipeId: 'butter', portions: 4 }),
    ).rejects.toThrow('dysk pełny');

    expect(await db.pantryStock.get('kurczak')).toMatchObject({ quantity: 1000 });
    expect((await db.stockMovements.toArray()).filter((m) => m.reason === 'COOK')).toEqual([]);
    expect((await db.weekPlanItems.toArray())[0]?.portionsDone).toBe(0);
  });
});
