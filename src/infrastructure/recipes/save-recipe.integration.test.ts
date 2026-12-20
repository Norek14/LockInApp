import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EMPTY_RECIPE_FORM, type RecipeFormValues } from '../../application/recipes/recipe-form';
import { saveRecipe } from '../../application/recipes/save-recipe';
import { aProduct } from '../../application/testing/fixtures';
import { createDexieRepositories } from '../db/dexie-repositories';
import { LockInDb } from '../db/lockin-db';
import { systemClock, uuidV7Generator } from '../system';

let n = 0;
let db: LockInDb;
let services: ReturnType<typeof createServices>;

function createServices(database: LockInDb) {
  return { ...createDexieRepositories(database), ids: uuidV7Generator, clock: systemClock };
}

const VALUES: RecipeFormValues = {
  ...EMPTY_RECIPE_FORM,
  name: 'Butter chicken',
  category: 'lunch',
  prepMinutes: '30',
  ingredients: [
    { productId: 'kurczak', quantity: '250' },
    { productId: 'ryz', quantity: '100' },
  ],
};

beforeEach(async () => {
  db = new LockInDb(`lockin-save-recipe-${String(++n)}`);
  services = createServices(db);
  await services.products.saveMany([aProduct({ id: 'kurczak' }), aProduct({ id: 'ryz' })]);
});

afterEach(async () => {
  db.close();
  await db.delete();
});

describe('saveRecipe na Dexie', () => {
  it('zapisuje przepis i składniki w jednej transakcji, edycja zastępuje skład', async () => {
    const created = await saveRecipe(services, { values: VALUES });
    if (!created.ok) throw new Error(created.error.message);

    const updated = await saveRecipe(services, {
      id: created.value.id,
      values: { ...VALUES, ingredients: [{ productId: 'ryz', quantity: '120' }] },
    });

    expect(updated.ok).toBe(true);
    expect(await db.recipes.count()).toBe(1);
    const ingredients = await services.recipes.getIngredients(created.value.id);
    expect(ingredients.map((i) => [i.productId, i.quantity])).toEqual([['ryz', 120]]);
  });

  it('błąd w trakcie zapisu wycofuje przepis razem ze składnikami', async () => {
    const created = await saveRecipe(services, { values: VALUES });
    if (!created.ok) throw new Error(created.error.message);
    // Awaria zapisu składników po zapisaniu przepisu — całość musi się wycofać.
    const failing = {
      ...services,
      recipes: {
        ...services.recipes,
        replaceIngredients: () => Promise.reject(new Error('awaria zapisu składników')),
      },
    };

    await expect(
      saveRecipe(failing, { id: created.value.id, values: { ...VALUES, name: 'Zmieniona nazwa' } }),
    ).rejects.toThrow('awaria zapisu składników');
    expect((await services.recipes.getById(created.value.id))?.name).toBe('Butter chicken');
    expect(await services.recipes.getIngredients(created.value.id)).toHaveLength(2);
  });
});
