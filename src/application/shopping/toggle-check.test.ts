import { describe, expect, it } from 'vitest';
import { cookPlanItem } from '../cooking/cook-plan-item';
import { setLowFlag } from '../pantry/set-low-flag';
import { getOrCreateWeekPlan, setPlanItemPortions } from '../plan/week-plan';
import { aProduct, aRecipe, anIngredient } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { togglePurchased } from './toggle-check';

async function setup() {
  const services = createTestServices();
  await services.products.saveMany([
    aProduct({ id: 'skyr', name: 'Skyr naturalny', packageSize: 450 }),
    aProduct({ id: 'oliwa', name: 'Oliwa', isStaple: true }),
  ]);
  const plan = await getOrCreateWeekPlan(services, '2026-12-21');
  if (!plan.ok) throw new Error(plan.error.message);
  return { services, weekPlanId: plan.value.id };
}

type Services = Awaited<ReturnType<typeof setup>>['services'];
const stockOf = async (services: Services, id: string) =>
  (await services.pantryStock.get(id))?.quantity ?? 0;
const sumOf = async (services: Services, id: string) =>
  (await services.stockMovements.listByProduct(id)).reduce((s, m) => s + m.delta, 0);

describe('togglePurchased', () => {
  it('„Skyr – 2 opak. (450 g)” odhaczony: stan +900 g z powodem PURCHASE', async () => {
    const { services, weekPlanId } = await setup();

    const result = await togglePurchased(services, {
      weekPlanId,
      productId: 'skyr',
      packages: 2,
      checked: true,
    });

    if (!result.ok) throw new Error(result.error.message);
    expect(result.value.check).toMatchObject({ packages: 2, checkedAt: 1_700_000_000_000 });
    expect(result.value.movements).toMatchObject([
      { productId: 'skyr', delta: 900, reason: 'PURCHASE', refId: result.value.check.id },
    ]);
    expect(await stockOf(services, 'skyr')).toBe(900);
  });

  it('odznaczenie cofa zakup ruchem odwrotnym w tym samym batchu', async () => {
    const { services, weekPlanId } = await setup();
    const command = { weekPlanId, productId: 'skyr', packages: 2 };
    const bought = await togglePurchased(services, { ...command, checked: true });
    const undone = await togglePurchased(services, { ...command, checked: false });

    if (!bought.ok || !undone.ok) throw new Error('nie powinno się zdarzyć');
    expect(undone.value.movements).toMatchObject([
      { delta: -900, reason: 'PURCHASE', batchId: bought.value.movements[0]?.batchId },
    ]);
    expect(undone.value.check).not.toHaveProperty('checkedAt');
    expect(await stockOf(services, 'skyr')).toBe(0);
    expect(await sumOf(services, 'skyr')).toBe(0);

    // Ponowne odhaczenie to nowy zakup.
    await togglePurchased(services, { ...command, checked: true });
    expect(await stockOf(services, 'skyr')).toBe(900);
  });

  it('podwójne stuknięcie nie księguje zakupu drugi raz', async () => {
    const { services, weekPlanId } = await setup();
    const command = { weekPlanId, productId: 'skyr', packages: 1, checked: true };
    await togglePurchased(services, command);
    const again = await togglePurchased(services, command);
    expect(again.ok && again.value.movements).toEqual([]);
    expect(await stockOf(services, 'skyr')).toBe(450);
  });

  it('cofnięcie po częściowym zużyciu nie schodzi poniżej zera', async () => {
    const { services, weekPlanId } = await setup();
    await services.recipes.save(aRecipe({ id: 'miska' }));
    await services.recipes.replaceIngredients('miska', [
      anIngredient({ recipeId: 'miska', productId: 'skyr', quantity: 300 }),
    ]);
    await setPlanItemPortions(services, { weekPlanId, recipeId: 'miska', portions: 1 });
    const command = { weekPlanId, productId: 'skyr', packages: 1 };
    await togglePurchased(services, { ...command, checked: true });
    await cookPlanItem(services, { weekPlanId, recipeId: 'miska', portions: 1 });
    expect(await stockOf(services, 'skyr')).toBe(150);

    const undone = await togglePurchased(services, { ...command, checked: false });

    expect(undone.ok && undone.value.movements.map((m) => [m.delta, m.reason])).toEqual([
      [-450, 'PURCHASE'],
      [300, 'ADJUST'],
    ]);
    expect(await stockOf(services, 'skyr')).toBe(0);
    expect(await sumOf(services, 'skyr')).toBe(0);
  });

  it('staple: odhaczenie gasi „kończy się”, odznaczenie przywraca; bez ruchów', async () => {
    const { services, weekPlanId } = await setup();
    await setLowFlag(services, { productId: 'oliwa', low: true });
    const command = { weekPlanId, productId: 'oliwa', packages: 1 };

    await togglePurchased(services, { ...command, checked: true });
    expect(await services.pantryStock.get('oliwa')).toMatchObject({ lowFlag: false });
    await togglePurchased(services, { ...command, checked: false });
    expect(await services.pantryStock.get('oliwa')).toMatchObject({ lowFlag: true });
    expect(await services.stockMovements.listByProduct('oliwa')).toEqual([]);
  });

  it('odrzuca nieznany plan, produkt i złą liczbę opakowań', async () => {
    const { services, weekPlanId } = await setup();
    const code = async (weekPlan: string, productId: string, packages: number) => {
      const r = await togglePurchased(services, {
        weekPlanId: weekPlan,
        productId,
        packages,
        checked: true,
      });
      return r.ok ? undefined : r.error.code;
    };
    expect(await code('brak', 'skyr', 1)).toBe('PLAN_NOT_FOUND');
    expect(await code(weekPlanId, 'brak', 1)).toBe('PRODUCT_NOT_FOUND');
    expect(await code(weekPlanId, 'skyr', 0)).toBe('SHOPPING_INVALID_PACKAGES');
    expect(await services.stockMovements.listByProduct('skyr')).toEqual([]);
  });
});
