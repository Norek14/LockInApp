import { describe, expect, it } from 'vitest';
import { cookPlanItem } from '../cooking/cook-plan-item';
import { eatRecipe } from '../cooking/eat-recipe';
import { undoCook } from '../cooking/undo-cook';
import { getOrCreateWeekPlan, setPlanItemPortions } from '../plan/week-plan';
import type { AppServices } from '../services';
import { aProduct, aRecipe, anIngredient } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { adjustStock } from './adjust-stock';
import { undoStockOperation } from './revert-batch';

async function setup(chicken = '1000') {
  const services = createTestServices();
  await services.products.saveMany([
    aProduct({ id: 'kurczak', packageSize: 500 }),
    aProduct({ id: 'ryz' }),
    aProduct({ id: 'oliwa', isStaple: true }),
  ]);
  await services.recipes.save(aRecipe({ id: 'butter' }));
  await services.recipes.replaceIngredients('butter', [
    anIngredient({ recipeId: 'butter', productId: 'kurczak', quantity: 200 }),
    anIngredient({ recipeId: 'butter', productId: 'oliwa', quantity: 10 }),
  ]);
  await adjustStock(services, { productId: 'kurczak', quantity: chicken });
  const plan = await getOrCreateWeekPlan(services, '2026-12-21');
  if (!plan.ok) throw new Error(plan.error.message);
  await setPlanItemPortions(services, {
    weekPlanId: plan.value.id,
    recipeId: 'butter',
    portions: 4,
  });
  return { services, weekPlanId: plan.value.id };
}

const stockOf = async (s: AppServices, id: string) => (await s.pantryStock.get(id))?.quantity ?? 0;
const sumOf = async (s: AppServices, id: string) =>
  (await s.stockMovements.listByProduct(id)).reduce((sum, m) => sum + m.delta, 0);
const portionsDone = async (s: AppServices, weekPlanId: string) =>
  (await s.weekPlans.listItems(weekPlanId))[0]?.portionsDone;

async function cook(s: AppServices, weekPlanId: string, portions: number) {
  const cooked = await cookPlanItem(s, { weekPlanId, recipeId: 'butter', portions });
  if (!cooked.ok) throw new Error(cooked.error.message);
  return cooked.value.movements[0]?.batchId;
}

describe('Cofnięcie ostatniej operacji (US-5.3)', () => {
  it('„Ugotowałem 4 porcje” → Cofnij: ruchy odwrotne w tym samym batchu, stan i portionsDone wracają', async () => {
    const { services, weekPlanId } = await setup();
    const batchId = await cook(services, weekPlanId, 4);
    expect(await stockOf(services, 'kurczak')).toBe(200);
    expect(await portionsDone(services, weekPlanId)).toBe(4);

    const undone = await undoCook(services, {
      weekPlanId,
      recipeId: 'butter',
      portions: 4,
      batchId,
    });

    expect(undone.ok && undone.value.portionsDone).toBe(0);
    expect(await stockOf(services, 'kurczak')).toBe(1000);
    expect(await sumOf(services, 'kurczak')).toBe(1000);
    const batch = await services.stockMovements.listByBatch(batchId ?? '');
    expect(batch.map((m) => [m.reason, m.delta])).toEqual([
      ['COOK', -800],
      ['COOK', 800],
    ]);
  });

  it('idempotentne: drugie „Cofnij” niczego nie zmienia', async () => {
    const { services, weekPlanId } = await setup();
    await cook(services, weekPlanId, 1);
    const batchId = await cook(services, weekPlanId, 2);
    const command = { weekPlanId, recipeId: 'butter', portions: 2, batchId };

    await undoCook(services, command);
    await undoCook(services, command);

    expect(await portionsDone(services, weekPlanId)).toBe(1);
    expect(await stockOf(services, 'kurczak')).toBe(800);
    expect(await services.stockMovements.listByBatch(batchId ?? '')).toHaveLength(2);
  });

  it('cofnięcie gotowania z brakami (stan przycięty do 0) przywraca stan sprzed operacji', async () => {
    const { services, weekPlanId } = await setup('300');
    const batchId = await cook(services, weekPlanId, 4);
    expect(await stockOf(services, 'kurczak')).toBe(0);

    await undoCook(services, { weekPlanId, recipeId: 'butter', portions: 4, batchId });

    expect(await stockOf(services, 'kurczak')).toBe(300);
    expect(await sumOf(services, 'kurczak')).toBe(300);
  });

  it('gdy stan zszedł w międzyczasie, cofnięcie nie schodzi poniżej zera; ponowne nie dubluje', async () => {
    const { services } = await setup('0');
    const bought = await adjustStock(services, { productId: 'kurczak', quantity: '500' });
    const batchId = bought.ok ? bought.value?.batchId : undefined;
    await eatRecipe(services, { recipeId: 'butter', portions: 2 }); // −400 g

    const first = await undoStockOperation(services, { batchId: batchId ?? '' });
    const second = await undoStockOperation(services, { batchId: batchId ?? '' });

    expect(first.ok && first.value.map((m) => [m.reason, m.delta])).toEqual([
      ['ADJUST', -500],
      ['ADJUST', 400],
    ]);
    expect(second.ok && second.value).toEqual([]);
    expect(await stockOf(services, 'kurczak')).toBe(0);
    expect(await sumOf(services, 'kurczak')).toBe(0);
  });

  it('„Zjadłem” → Cofnij; nieznany batch → błąd', async () => {
    const { services } = await setup();
    const eaten = await eatRecipe(services, { recipeId: 'butter', portions: 1 });
    if (!eaten.ok) throw new Error(eaten.error.message);

    await undoStockOperation(services, { batchId: eaten.value[0]?.batchId ?? '' });

    expect(await stockOf(services, 'kurczak')).toBe(1000);
    expect(await undoStockOperation(services, { batchId: 'brak' })).toMatchObject({
      ok: false,
      error: { code: 'UNDO_NOT_FOUND' },
    });
  });
});
