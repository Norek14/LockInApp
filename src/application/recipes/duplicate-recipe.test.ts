import { describe, expect, it } from 'vitest';
import type { Recipe } from '../../domain/model';
import { anIngredient, aRecipe } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { duplicateRecipe } from './duplicate-recipe';

async function setup(overrides: Partial<Recipe> = {}) {
  const services = createTestServices();
  const source = aRecipe({
    id: 'burrito',
    slug: 'burrito-z-kurczakiem',
    name: 'Burrito z kurczakiem',
    fridgeDays: 3,
    ...overrides,
  });
  await services.recipes.saveMany([source]);
  await services.recipes.replaceIngredients('burrito', [
    anIngredient({ recipeId: 'burrito', productId: 'kurczak', quantity: 200 }),
    anIngredient({ recipeId: 'burrito', productId: 'ryz', quantity: 80 }),
  ]);
  const duplicate = async (recipeId = 'burrito') => {
    const result = await duplicateRecipe(services, { recipeId });
    if (!result.ok) throw new Error(result.error.message);
    return result.value;
  };
  return { services, source, duplicate };
}

describe('duplicateRecipe (US-3.4)', () => {
  it('tworzy „(kopia)” z tymi samymi składnikami i nowym slugiem, oryginał bez zmian', async () => {
    const { services, source, duplicate } = await setup();
    const copy = await duplicate();

    expect(copy).toEqual({
      ...source,
      id: copy.id,
      slug: 'burrito-z-kurczakiem-kopia',
      name: 'Burrito z kurczakiem (kopia)',
      updatedAt: copy.updatedAt,
    });
    expect(copy.id).not.toBe('burrito');

    const original = await services.recipes.getIngredients('burrito');
    const copied = await services.recipes.getIngredients(copy.id);
    const amounts = (rows: typeof copied) =>
      rows.map((i) => `${i.productId}:${String(i.quantity)}`);
    expect(amounts(copied).sort()).toEqual(['kurczak:200', 'ryz:80']);
    expect(amounts(original).sort()).toEqual(['kurczak:200', 'ryz:80']);
    expect(new Set([...original, ...copied].map((i) => i.id)).size).toBe(4);
    expect(await services.recipes.getById('burrito')).toEqual(source);
  });

  it('kolejne kopie, także kopia kopii, dostają numer', async () => {
    const { duplicate } = await setup();
    const first = await duplicate();
    expect((await duplicate()).name).toBe('Burrito z kurczakiem (kopia 2)');
    expect(await duplicate(first.id)).toMatchObject({
      name: 'Burrito z kurczakiem (kopia 3)',
      slug: 'burrito-z-kurczakiem-kopia-3',
    });
  });

  it('kopia zarchiwizowanego przepisu jest aktywna, a długa nazwa mieści się w limicie', async () => {
    const { duplicate } = await setup({ archivedAt: 1, name: 'a'.repeat(120) });
    const copy = await duplicate();
    expect(copy).not.toHaveProperty('archivedAt');
    expect(copy.name).toBe(`${'a'.repeat(112)} (kopia)`);
  });

  it('nieznany przepis → błąd', async () => {
    const { services } = await setup();
    expect(await duplicateRecipe(services, { recipeId: 'brak' })).toMatchObject({
      ok: false,
      error: { code: 'RECIPE_NOT_FOUND' },
    });
  });
});
