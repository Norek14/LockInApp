import { describe, expect, it } from 'vitest';
import { aRecipe } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { copyPreviousWeekPlan } from './copy-week-plan';
import { getOrCreateWeekPlan, setPlanItemPortions } from './week-plan';

async function planFor(services: ReturnType<typeof createTestServices>, weekStart: string) {
  const plan = await getOrCreateWeekPlan(services, weekStart);
  if (!plan.ok) throw new Error(plan.error.message);
  return plan.value.id;
}

async function setup() {
  const services = createTestServices();
  const ids = Array.from({ length: 8 }, (_, i) => `r${String(i + 1)}`);
  await services.recipes.saveMany(ids.map((id) => aRecipe({ id, name: `Przepis ${id}` })));
  const previous = await planFor(services, '2026-12-14');
  for (const [i, recipeId] of ids.entries()) {
    await setPlanItemPortions(services, { weekPlanId: previous, recipeId, portions: i + 1 });
  }
  const items = await services.weekPlans.listItems(previous);
  for (const item of items) await services.weekPlans.saveItem({ ...item, portionsDone: 1 });
  const current = await planFor(services, '2026-12-21');
  return { services, previous, current };
}

describe('copyPreviousWeekPlan (US-6.4)', () => {
  it('pusty plan + poprzedni z 8 pozycjami → te same 8 pozycji, ugotowane wyzerowane', async () => {
    const { services, previous, current } = await setup();

    const result = await copyPreviousWeekPlan(services, { weekPlanId: current });

    expect(result.ok && result.value.skipped).toEqual([]);
    const copied = await services.weekPlans.listItems(current);
    expect(copied).toHaveLength(8);
    const summary = (items: typeof copied) =>
      items
        .map((i) => [i.recipeId, i.portions])
        .sort(([a], [b]) => String(a).localeCompare(String(b)));
    expect(summary(copied)).toEqual(summary(await services.weekPlans.listItems(previous)));
    expect(copied.every((i) => i.portionsDone === 0 && i.weekPlanId === current)).toBe(true);
    // Poprzedni tydzień bez zmian.
    expect((await services.weekPlans.listItems(previous)).every((i) => i.portionsDone === 1)).toBe(
      true,
    );
  });

  it('zarchiwizowane przepisy są pominięte z informacją', async () => {
    const { services, current } = await setup();
    const r2 = await services.recipes.getById('r2');
    if (r2) await services.recipes.save({ ...r2, archivedAt: 5 });

    const result = await copyPreviousWeekPlan(services, { weekPlanId: current });

    expect(result.ok && result.value.skipped).toEqual(['Przepis r2']);
    expect(await services.weekPlans.listItems(current)).toHaveLength(7);
  });

  it('niepusty plan albo brak planu w poprzednim tygodniu → błąd, nic nie zapisuje', async () => {
    const { services, current } = await setup();
    await setPlanItemPortions(services, { weekPlanId: current, recipeId: 'r1', portions: 2 });
    expect(await copyPreviousWeekPlan(services, { weekPlanId: current })).toMatchObject({
      ok: false,
      error: { code: 'PLAN_NOT_EMPTY' },
    });

    const lonely = await planFor(services, '2027-03-01');
    expect(await copyPreviousWeekPlan(services, { weekPlanId: lonely })).toMatchObject({
      ok: false,
      error: { code: 'PLAN_NO_PREVIOUS', message: 'Poprzedni tydzień nie ma planu' },
    });
    expect(await services.weekPlans.listItems(lonely)).toEqual([]);
  });
});
