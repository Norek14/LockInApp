import { describe, expect, it } from 'vitest';
import { cookPlanItem } from '../cooking/cook-plan-item';
import { eatRecipe } from '../cooking/eat-recipe';
import { getOrCreateWeekPlan, setPlanItemPortions } from '../plan/week-plan';
import { aMovement, anIngredient, aProduct, aRecipe } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { adjustStock } from './adjust-stock';
import { productHistory } from './product-history';
import { undoStockOperation } from './revert-batch';

async function setup() {
  let now = 1000;
  const services = createTestServices({ clock: { now: () => (now += 1000) } });
  await services.products.saveMany([aProduct({ id: 'kurczak' })]);
  await services.recipes.saveMany([aRecipe({ id: 'butter', name: 'Butter chicken' })]);
  await services.recipes.replaceIngredients('butter', [
    anIngredient({ recipeId: 'butter', productId: 'kurczak', quantity: 200 }),
  ]);
  return services;
}

describe('productHistory (US-4.5)', () => {
  it('zakup, gotowanie i korekta: od najnowszego, z przepisem i stanem po ruchu', async () => {
    const services = await setup();
    await services.stockMovements.append([
      aMovement({ productId: 'kurczak', delta: 1000, refId: 'check', createdAt: 1 }),
    ]);
    await services.pantryStock.save({
      productId: 'kurczak',
      quantity: 1000,
      lowFlag: false,
      updatedAt: 1,
    });
    const plan = await getOrCreateWeekPlan(services, '2026-12-21');
    if (!plan.ok) throw new Error(plan.error.message);
    const weekPlanId = plan.value.id;
    await setPlanItemPortions(services, { weekPlanId, recipeId: 'butter', portions: 4 });
    await cookPlanItem(services, { weekPlanId, recipeId: 'butter', portions: 2 });
    await adjustStock(services, { productId: 'kurczak', quantity: '500' });

    const history = await productHistory(services, 'kurczak');

    expect(history.map((e) => [e.reason, e.delta, e.balance, e.recipeName])).toEqual([
      ['ADJUST', -100, 500, undefined],
      ['COOK', -400, 600, 'Butter chicken'],
      ['PURCHASE', 1000, 1000, undefined],
    ]);
    expect(history.every((e) => !e.undo && !e.clip)).toBe(true);
  });

  it('zużycie ponad stan: wyrównanie do 0 jest osobnym ruchem, stan tylko na końcu operacji', async () => {
    const services = await setup();
    await adjustStock(services, { productId: 'kurczak', quantity: '150' });
    await eatRecipe(services, { recipeId: 'butter', portions: 1 });

    const [clip, eat] = await productHistory(services, 'kurczak');

    expect(clip).toMatchObject({ clip: true, delta: 50, balance: 0, recipeName: 'Butter chicken' });
    expect(eat).toMatchObject({ reason: 'EAT', delta: -200, clip: false });
    expect(eat).not.toHaveProperty('balance');
  });

  it('oznacza cofnięcie operacji', async () => {
    const services = await setup();
    const adjusted = await adjustStock(services, { productId: 'kurczak', quantity: '300' });
    if (!adjusted.ok || !adjusted.value) throw new Error('brak ruchu');
    await undoStockOperation(services, { batchId: adjusted.value.batchId });

    const history = await productHistory(services, 'kurczak');

    expect(history.map((e) => [e.delta, e.undo, e.balance])).toEqual([
      [-300, true, 0],
      [300, false, 300],
    ]);
  });

  it('produkt bez ruchów ma pustą historię', async () => {
    expect(await productHistory(await setup(), 'kurczak')).toEqual([]);
  });
});
