import { describe, expect, it } from 'vitest';
import { aRecipe } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { getOrCreateWeekPlan, setPlanItemPortions } from './week-plan';

async function setup() {
  const services = createTestServices();
  await services.recipes.save(aRecipe({ id: 'butter', name: 'Butter chicken' }));
  const plan = await getOrCreateWeekPlan(services, '2026-12-21');
  if (!plan.ok) throw new Error(plan.error.message);
  return { services, plan: plan.value };
}

describe('getOrCreateWeekPlan', () => {
  it('tworzy pusty plan dla tygodnia od poniedziałku i zwraca go przy kolejnym wywołaniu', async () => {
    const services = createTestServices();
    const first = await getOrCreateWeekPlan(services, '2026-12-21');
    const second = await getOrCreateWeekPlan(services, '2026-12-21');

    expect(first).toEqual({
      ok: true,
      value: { id: 'id-1', weekStart: '2026-12-21', updatedAt: 1_700_000_000_000 },
    });
    expect(second).toEqual(first);
    expect(await services.weekPlans.listItems('id-1')).toEqual([]);
  });

  it('każdy tydzień ma osobny plan', async () => {
    const services = createTestServices();
    const current = await getOrCreateWeekPlan(services, '2026-12-21');
    const next = await getOrCreateWeekPlan(services, '2026-12-28');
    expect(current.ok && next.ok && current.value.id !== next.value.id).toBe(true);
  });

  it('odrzuca dzień inny niż poniedziałek i niepoprawną datę', async () => {
    const services = createTestServices();
    for (const day of ['2026-12-24', '2026-02-30', 'jutro']) {
      expect(await getOrCreateWeekPlan(services, day)).toMatchObject({
        ok: false,
        error: { code: 'PLAN_INVALID_WEEK' },
      });
    }
  });
});

describe('setPlanItemPortions', () => {
  it('dodaje przepis z 4 porcjami i 0 ugotowanymi', async () => {
    const { services, plan } = await setup();
    const result = await setPlanItemPortions(services, {
      weekPlanId: plan.id,
      recipeId: 'butter',
      portions: 4,
    });

    expect(result.ok && result.value).toMatchObject({
      recipeId: 'butter',
      portions: 4,
      portionsDone: 0,
    });
    expect(await services.weekPlans.listItems(plan.id)).toHaveLength(1);
  });

  it('zmienia porcje istniejącej pozycji i usuwa ją przy 0', async () => {
    const { services, plan } = await setup();
    const command = { weekPlanId: plan.id, recipeId: 'butter' };
    const added = await setPlanItemPortions(services, { ...command, portions: 4 });
    await setPlanItemPortions(services, { ...command, portions: 6 });

    const [item] = await services.weekPlans.listItems(plan.id);
    expect(item).toMatchObject({ portions: 6 });
    expect(item?.id).toBe(added.ok ? added.value?.id : undefined);

    expect(await setPlanItemPortions(services, { ...command, portions: 0 })).toEqual({
      ok: true,
      value: null,
    });
    expect(await services.weekPlans.listItems(plan.id)).toEqual([]);
  });

  it('nie schodzi poniżej porcji ugotowanych', async () => {
    const { services, plan } = await setup();
    await services.weekPlans.saveItem({
      id: 'item',
      weekPlanId: plan.id,
      recipeId: 'butter',
      portions: 4,
      portionsDone: 2,
    });
    const command = { weekPlanId: plan.id, recipeId: 'butter' };

    for (const portions of [1, 0]) {
      expect(await setPlanItemPortions(services, { ...command, portions })).toEqual({
        ok: false,
        error: { code: 'PLAN_BELOW_COOKED', message: 'Ugotowano już 2 porcje — mniej się nie da' },
      });
    }
    expect(await setPlanItemPortions(services, { ...command, portions: 2 })).toMatchObject({
      ok: true,
    });
  });

  it('odrzuca nieznany przepis, nieznany plan i złą liczbę porcji', async () => {
    const { services, plan } = await setup();
    expect(
      await setPlanItemPortions(services, { weekPlanId: plan.id, recipeId: 'brak', portions: 1 }),
    ).toMatchObject({ ok: false, error: { code: 'PLAN_UNKNOWN_RECIPE' } });
    expect(
      await setPlanItemPortions(services, { weekPlanId: 'brak', recipeId: 'butter', portions: 1 }),
    ).toMatchObject({ ok: false, error: { code: 'PLAN_NOT_FOUND' } });
    for (const portions of [-1, 1.5, 51]) {
      expect(
        await setPlanItemPortions(services, { weekPlanId: plan.id, recipeId: 'butter', portions }),
      ).toMatchObject({ ok: false, error: { code: 'PLAN_INVALID_PORTIONS' } });
    }
  });
});
