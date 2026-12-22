import { describe, expect, it } from 'vitest';
import { copyPreviousWeekPlan } from '../plan/copy-week-plan';
import { getOrCreateWeekPlan, setPlanItemPortions } from '../plan/week-plan';
import { aRecipe } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { archiveRecipe, recipePlanUsage, restoreRecipe } from './archive-recipe';

/** Czwartek 24.12.2026 — bieżący tydzień od 21 grudnia. */
const NOW = Date.parse('2026-12-24T12:00:00+01:00');

async function setup() {
  const services = createTestServices({ clock: { now: () => NOW } });
  await services.recipes.saveMany([
    aRecipe({ id: 'butter', name: 'Butter chicken' }),
    aRecipe({ id: 'owsianka', name: 'Owsianka' }),
  ]);
  const weeks: Record<string, string> = {};
  for (const week of ['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04']) {
    const plan = await getOrCreateWeekPlan(services, week);
    if (!plan.ok) throw new Error(plan.error.message);
    weeks[week] = plan.value.id;
    await setPlanItemPortions(services, {
      weekPlanId: plan.value.id,
      recipeId: 'butter',
      portions: 4,
    });
    await setPlanItemPortions(services, {
      weekPlanId: plan.value.id,
      recipeId: 'owsianka',
      portions: 2,
    });
  }
  return { services, weeks };
}

const recipeIds = async (services: ReturnType<typeof createTestServices>, weekPlanId: string) =>
  (await services.weekPlans.listItems(weekPlanId)).map((i) => i.recipeId).sort();

describe('archiveRecipe (US-3.5)', () => {
  it('przepis w bieżącym planie: ostrzeżenie pokazuje bieżący tydzień i kolejne tygodnie', async () => {
    const { services } = await setup();
    const usage = await recipePlanUsage(services, 'butter');
    expect(usage.currentWeek).toMatchObject({ recipeId: 'butter', portions: 4 });
    expect(usage.futureWeeks).toBe(2);
  });

  it('po potwierdzeniu znika z planów kolejnych tygodni, ale nie z bieżącego ani z historii', async () => {
    const { services, weeks } = await setup();

    const result = await archiveRecipe(services, { recipeId: 'butter' });

    expect(result.ok && result.value.removedFromWeeks).toBe(2);
    expect(result.ok && result.value.recipe.archivedAt).toBe(NOW);
    expect(await recipeIds(services, weeks['2026-12-14'] ?? '')).toEqual(['butter', 'owsianka']);
    expect(await recipeIds(services, weeks['2026-12-21'] ?? '')).toEqual(['butter', 'owsianka']);
    expect(await recipeIds(services, weeks['2026-12-28'] ?? '')).toEqual(['owsianka']);
    expect(await recipeIds(services, weeks['2027-01-04'] ?? '')).toEqual(['owsianka']);
    expect((await services.recipes.list()).map((r) => r.id)).toEqual(['owsianka']);
  });

  it('przyszła pozycja z ugotowanymi porcjami zostaje (to już historia)', async () => {
    const { services, weeks } = await setup();
    const nextWeek = weeks['2026-12-28'] ?? '';
    const [item] = (await services.weekPlans.listItems(nextWeek)).filter(
      (i) => i.recipeId === 'butter',
    );
    if (item) await services.weekPlans.saveItem({ ...item, portionsDone: 1 });

    const result = await archiveRecipe(services, { recipeId: 'butter' });

    expect(result.ok && result.value.removedFromWeeks).toBe(1);
    expect(await recipeIds(services, nextWeek)).toEqual(['butter', 'owsianka']);
  });

  it('zarchiwizowany nie jest kopiowany do kolejnego tygodnia; przywrócenie wraca go na listę', async () => {
    const { services } = await setup();
    await archiveRecipe(services, { recipeId: 'owsianka' });
    const empty = await getOrCreateWeekPlan(services, '2027-01-18');
    const previous = await getOrCreateWeekPlan(services, '2027-01-11');
    if (!empty.ok || !previous.ok) throw new Error('plan');
    await services.weekPlans.saveItem({
      id: 'i-o',
      weekPlanId: previous.value.id,
      recipeId: 'owsianka',
      portions: 2,
      portionsDone: 0,
    });
    const copied = await copyPreviousWeekPlan(services, { weekPlanId: empty.value.id });
    expect(copied.ok && copied.value.skipped).toEqual(['Owsianka']);

    const restored = await restoreRecipe(services, { recipeId: 'owsianka' });

    expect(restored.ok && restored.value).not.toHaveProperty('archivedAt');
    expect(await services.recipes.list()).toHaveLength(2);
    expect(await archiveRecipe(services, { recipeId: 'brak' })).toMatchObject({
      ok: false,
      error: { code: 'RECIPE_NOT_FOUND' },
    });
  });
});
