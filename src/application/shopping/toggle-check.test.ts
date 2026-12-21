import { describe, expect, it } from 'vitest';
import { getOrCreateWeekPlan } from '../plan/week-plan';
import { createTestServices } from '../testing/test-services';
import { toggleShoppingCheck } from './toggle-check';

async function setup() {
  const services = createTestServices();
  const plan = await getOrCreateWeekPlan(services, '2026-12-21');
  if (!plan.ok) throw new Error(plan.error.message);
  return { services, weekPlanId: plan.value.id };
}

describe('toggleShoppingCheck', () => {
  it('odhacza z liczbą opakowań i odznacza tę samą pozycję', async () => {
    const { services, weekPlanId } = await setup();
    const command = { weekPlanId, productId: 'ryz', packages: 2 };

    const checked = await toggleShoppingCheck(services, { ...command, checked: true });
    expect(checked.ok && checked.value).toMatchObject({
      productId: 'ryz',
      packages: 2,
      checkedAt: 1_700_000_000_000,
    });

    const unchecked = await toggleShoppingCheck(services, { ...command, checked: false });
    const checks = await services.shoppingChecks.listByPlan(weekPlanId);
    expect(checks).toHaveLength(1);
    expect(checks[0]).toEqual(unchecked.ok && unchecked.value);
    expect(checks[0]).not.toHaveProperty('checkedAt');
  });

  it('odrzuca nieznany plan i złą liczbę opakowań', async () => {
    const { services, weekPlanId } = await setup();
    const noPlan = await toggleShoppingCheck(services, {
      weekPlanId: 'brak',
      productId: 'ryz',
      packages: 1,
      checked: true,
    });
    expect(noPlan.ok ? undefined : noPlan.error.code).toBe('PLAN_NOT_FOUND');
    const zero = await toggleShoppingCheck(services, {
      weekPlanId,
      productId: 'ryz',
      packages: 0,
      checked: true,
    });
    expect(zero.ok).toBe(false);
  });
});
