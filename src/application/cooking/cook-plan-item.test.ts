import { describe, expect, it } from 'vitest';
import { getOrCreateWeekPlan, setPlanItemPortions } from '../plan/week-plan';
import { adjustStock } from '../pantry/adjust-stock';
import { aProduct, aRecipe, anIngredient } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { cookPlanItem } from './cook-plan-item';

async function setup() {
  const services = createTestServices();
  await services.products.saveMany([
    aProduct({ id: 'kurczak', name: 'Pierś z kurczaka' }),
    aProduct({ id: 'ryz', name: 'Ryż' }),
    aProduct({ id: 'oliwa', name: 'Oliwa', isStaple: true }),
  ]);
  await services.recipes.save(aRecipe({ id: 'butter', name: 'Butter chicken' }));
  await services.recipes.replaceIngredients('butter', [
    anIngredient({ recipeId: 'butter', productId: 'kurczak', quantity: 200 }),
    anIngredient({ recipeId: 'butter', productId: 'ryz', quantity: 100 }),
    anIngredient({ recipeId: 'butter', productId: 'oliwa', quantity: 10 }),
  ]);
  const plan = await getOrCreateWeekPlan(services, '2026-12-21');
  if (!plan.ok) throw new Error(plan.error.message);
  await setPlanItemPortions(services, {
    weekPlanId: plan.value.id,
    recipeId: 'butter',
    portions: 4,
  });
  await adjustStock(services, { productId: 'kurczak', quantity: '1000' });
  await adjustStock(services, { productId: 'ryz', quantity: '1000' });
  return { services, weekPlanId: plan.value.id };
}

const stockOf = async (services: Awaited<ReturnType<typeof setup>>['services'], id: string) =>
  (await services.pantryStock.get(id))?.quantity;

describe('cookPlanItem', () => {
  it('Butter chicken 4 porcje: kurczak 1000 → 200 g, plan 4 z 4, wspólny batch COOK', async () => {
    const { services, weekPlanId } = await setup();

    const result = await cookPlanItem(services, { weekPlanId, recipeId: 'butter', portions: 4 });

    if (!result.ok) throw new Error(result.error.message);
    expect(await stockOf(services, 'kurczak')).toBe(200);
    expect(await stockOf(services, 'ryz')).toBe(600);
    expect(result.value.item).toMatchObject({ portions: 4, portionsDone: 4 });
    expect((await services.weekPlans.listItems(weekPlanId))[0]?.portionsDone).toBe(4);

    const { movements } = result.value;
    expect(movements.map((m) => [m.productId, m.delta, m.reason])).toEqual([
      ['kurczak', -800, 'COOK'],
      ['ryz', -400, 'COOK'],
    ]);
    expect(new Set(movements.map((m) => m.batchId)).size).toBe(1);
    expect(movements.every((m) => m.refId === result.value.item.id)).toBe(true);
  });

  it('produkt „zawsze w domu” nie generuje ruchu', async () => {
    const { services, weekPlanId } = await setup();
    await cookPlanItem(services, { weekPlanId, recipeId: 'butter', portions: 2 });
    expect(await services.stockMovements.listByProduct('oliwa')).toEqual([]);
    expect(await services.pantryStock.get('oliwa')).toBeUndefined();
  });

  it('brak stanu: pełne zużycie i przycięcie do 0 ruchem ADJUST w tym samym batchu', async () => {
    const { services, weekPlanId } = await setup();
    await adjustStock(services, { productId: 'kurczak', quantity: '300' });

    const result = await cookPlanItem(services, { weekPlanId, recipeId: 'butter', portions: 4 });

    if (!result.ok) throw new Error(result.error.message);
    expect(await stockOf(services, 'kurczak')).toBe(0);
    const chicken = result.value.movements.filter((m) => m.productId === 'kurczak');
    expect(chicken.map((m) => [m.delta, m.reason])).toEqual([
      [-800, 'COOK'],
      [500, 'ADJUST'],
    ]);
    const sum = (await services.stockMovements.listByProduct('kurczak')).reduce(
      (total, m) => total + m.delta,
      0,
    );
    expect(sum).toBe(0);
  });

  it('gotowanie na raty i limit pozostałych porcji', async () => {
    const { services, weekPlanId } = await setup();
    const cook = (portions: number) =>
      cookPlanItem(services, { weekPlanId, recipeId: 'butter', portions });

    expect((await cook(3)).ok).toBe(true);
    const tooMany = await cook(2);
    expect(tooMany.ok ? undefined : tooMany.error.message).toBe('Do ugotowania zostało: 1 porcja');
    expect((await cook(1)).ok).toBe(true);
    const done = await cook(1);
    expect(done.ok ? undefined : done.error.message).toBe('Wszystkie porcje są już ugotowane');
    const zero = await cookPlanItem(services, { weekPlanId, recipeId: 'butter', portions: 0 });
    expect(zero.ok).toBe(false);
    expect(await stockOf(services, 'kurczak')).toBe(200);
  });

  it('przepis spoza planu', async () => {
    const { services, weekPlanId } = await setup();
    const result = await cookPlanItem(services, { weekPlanId, recipeId: 'inny', portions: 1 });
    expect(result.ok ? undefined : result.error.code).toBe('COOK_NOT_PLANNED');
  });
});
