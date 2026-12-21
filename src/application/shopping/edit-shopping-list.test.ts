import { describe, expect, it } from 'vitest';
import { shoppingList } from '../../domain/shopping';
import { getOrCreateWeekPlan, setPlanItemPortions } from '../plan/week-plan';
import type { AppServices } from '../services';
import { aProduct, aRecipe, anIngredient } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { addShoppingItem, removeShoppingItem, setShoppingPackages } from './edit-shopping-list';
import { togglePurchased } from './toggle-check';

async function setup() {
  const services = createTestServices();
  await services.products.saveMany([
    aProduct({ id: 'skyr', name: 'Skyr', category: 'dairy_eggs', packageSize: 450 }),
    aProduct({
      id: 'banan',
      name: 'Banan',
      category: 'produce',
      baseUnit: 'szt',
      packageSize: 1,
    }),
    aProduct({ id: 'stary', archivedAt: 1 }),
  ]);
  await services.recipes.save(aRecipe({ id: 'owsianka' }));
  await services.recipes.replaceIngredients('owsianka', [
    anIngredient({ recipeId: 'owsianka', productId: 'skyr', quantity: 150 }),
  ]);
  const plan = await getOrCreateWeekPlan(services, '2026-12-21');
  if (!plan.ok) throw new Error(plan.error.message);
  return { services, weekPlanId: plan.value.id };
}

async function lines(services: AppServices, weekPlanId: string) {
  const sections = shoppingList({
    items: await services.weekPlans.listItems(weekPlanId),
    ingredients: await services.recipes.listAllIngredients(),
    products: await services.products.list({ includeArchived: true }),
    stocks: await services.pantryStock.list(),
    checks: await services.shoppingChecks.listByPlan(weekPlanId),
  });
  return sections.flatMap((s) =>
    s.lines.map((l) => ({
      category: s.category,
      id: l.product.id,
      packages: l.packages,
      reason: l.reason,
    })),
  );
}

describe('edycja listy zakupów (US-7.3)', () => {
  it('pozycja z 1 opakowaniem: zmiana na 2 i odhaczenie → stan rośnie o 2 opakowania', async () => {
    const { services, weekPlanId } = await setup();
    await setPlanItemPortions(services, { weekPlanId, recipeId: 'owsianka', portions: 2 });
    expect(await lines(services, weekPlanId)).toMatchObject([{ id: 'skyr', packages: 1 }]);

    const set = await setShoppingPackages(services, { weekPlanId, productId: 'skyr', packages: 2 });
    expect(set.ok).toBe(true);
    const [line] = await lines(services, weekPlanId);
    expect(line?.packages).toBe(2);

    await togglePurchased(services, {
      weekPlanId,
      productId: 'skyr',
      checked: true,
      packages: line?.packages ?? 0,
    });
    expect((await services.pantryStock.get('skyr'))?.quantity).toBe(900);
    // Odznaczenie zachowuje ręcznie ustawioną liczbę.
    await togglePurchased(services, { weekPlanId, productId: 'skyr', checked: false, packages: 2 });
    expect((await lines(services, weekPlanId))[0]?.packages).toBe(2);
  });

  it('ręcznie dodany „Banan – 6 szt.” pojawia się w dziale Warzywa i owoce', async () => {
    const { services, weekPlanId } = await setup();

    const added = await addShoppingItem(services, { weekPlanId, productId: 'banan', packages: 6 });

    expect(added.ok && added.value).toMatchObject({
      manual: true,
      packagesEdited: true,
      packages: 6,
    });
    expect(await lines(services, weekPlanId)).toEqual([
      { category: 'produce', id: 'banan', packages: 6, reason: 'manual' },
    ]);
    await togglePurchased(services, { weekPlanId, productId: 'banan', checked: true, packages: 6 });
    expect((await services.pantryStock.get('banan'))?.quantity).toBe(6);
    expect((await services.shoppingChecks.listByPlan(weekPlanId))[0]?.manual).toBe(true);
  });

  it('usunięcie ręcznej pozycji; pozycji z planu ani kupionej usunąć się nie da', async () => {
    const { services, weekPlanId } = await setup();
    await setPlanItemPortions(services, { weekPlanId, recipeId: 'owsianka', portions: 2 });
    await addShoppingItem(services, { weekPlanId, productId: 'banan', packages: 6 });
    await setShoppingPackages(services, { weekPlanId, productId: 'skyr', packages: 2 });

    expect(await removeShoppingItem(services, { weekPlanId, productId: 'skyr' })).toMatchObject({
      ok: false,
      error: { code: 'SHOPPING_NOT_MANUAL' },
    });
    expect((await removeShoppingItem(services, { weekPlanId, productId: 'banan' })).ok).toBe(true);
    expect((await lines(services, weekPlanId)).map((l) => l.id)).toEqual(['skyr']);

    await addShoppingItem(services, { weekPlanId, productId: 'banan', packages: 1 });
    await togglePurchased(services, { weekPlanId, productId: 'banan', checked: true, packages: 1 });
    expect(await removeShoppingItem(services, { weekPlanId, productId: 'banan' })).toMatchObject({
      ok: false,
      error: { code: 'SHOPPING_ALREADY_BOUGHT' },
    });
  });

  it('walidacja: liczba opakowań 1–99, kupiona pozycja, zarchiwizowany produkt', async () => {
    const { services, weekPlanId } = await setup();
    const code = async (result: Promise<{ ok: boolean; error?: { code: string } }>) =>
      (await result).error?.code;

    expect(
      await code(setShoppingPackages(services, { weekPlanId, productId: 'skyr', packages: 0 })),
    ).toBe('SHOPPING_INVALID_PACKAGES');
    expect(
      await code(addShoppingItem(services, { weekPlanId, productId: 'skyr', packages: 100 })),
    ).toBe('SHOPPING_INVALID_PACKAGES');
    expect(
      await code(addShoppingItem(services, { weekPlanId, productId: 'stary', packages: 1 })),
    ).toBe('PRODUCT_ARCHIVED');
    expect(
      await code(addShoppingItem(services, { weekPlanId, productId: 'brak', packages: 1 })),
    ).toBe('PRODUCT_NOT_FOUND');
    await togglePurchased(services, { weekPlanId, productId: 'skyr', checked: true, packages: 1 });
    expect(
      await code(setShoppingPackages(services, { weekPlanId, productId: 'skyr', packages: 3 })),
    ).toBe('SHOPPING_ALREADY_BOUGHT');
  });
});
