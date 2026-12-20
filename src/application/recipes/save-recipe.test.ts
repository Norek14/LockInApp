import { describe, expect, it } from 'vitest';
import { aProduct, aRecipe, anIngredient } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import {
  DUPLICATE_INGREDIENT,
  EMPTY_RECIPE_FORM,
  NO_INGREDIENTS,
  readQuantity,
  recipeFormSchema,
  recipeToFormValues,
  type RecipeFormValues,
} from './recipe-form';
import { saveRecipe } from './save-recipe';

const BUTTER: RecipeFormValues = {
  ...EMPTY_RECIPE_FORM,
  name: 'Butter chicken',
  category: 'lunch',
  taste: 'savory',
  prepMinutes: '30',
  fridgeDays: '4',
  freezable: true,
  equipment: 'patelnia, Garnek; patelnia',
  instructions: '  Duś 15 min.  ',
  ingredients: [
    { productId: 'kurczak', quantity: '250' },
    { productId: 'ryz', quantity: '100' },
  ],
};

const messagesFor = (values: RecipeFormValues) => {
  const result = recipeFormSchema.safeParse(values);
  const messages: Record<string, string> = {};
  if (!result.success)
    for (const i of result.error.issues) messages[i.path.join('.')] ??= i.message;
  return messages;
};

async function servicesWithProducts() {
  const services = createTestServices();
  await services.products.saveMany([
    aProduct({ id: 'kurczak', slug: 'piers-z-kurczaka' }),
    aProduct({ id: 'ryz', slug: 'ryz' }),
    aProduct({ id: 'stary', slug: 'stary', archivedAt: 1 }),
  ]);
  return services;
}

describe('recipeFormSchema', () => {
  it('zamienia pola na typy przepisu i normalizuje sprzęt', () => {
    expect(recipeFormSchema.parse(BUTTER)).toEqual({
      name: 'Butter chicken',
      category: 'lunch',
      taste: 'savory',
      prepMinutes: 30,
      fridgeDays: 4,
      freezable: true,
      equipment: ['Patelnia', 'Garnek'],
      instructions: 'Duś 15 min.',
      ingredients: [
        { productId: 'kurczak', quantity: 250 },
        { productId: 'ryz', quantity: 100 },
      ],
    });
  });

  it('dni w lodówce są opcjonalne', () => {
    expect(recipeFormSchema.parse({ ...BUTTER, fridgeDays: ' ' }).fridgeDays).toBeUndefined();
  });

  it('blokuje przepis bez składników', () => {
    expect(messagesFor({ ...BUTTER, ingredients: [] })).toEqual({ ingredients: NO_INGREDIENTS });
  });

  it('blokuje ten sam produkt dwa razy', () => {
    const ingredients = [
      { productId: 'kurczak', quantity: '100' },
      { productId: 'kurczak', quantity: '50' },
    ];
    expect(messagesFor({ ...BUTTER, ingredients })).toEqual({ ingredients: DUPLICATE_INGREDIENT });
  });

  it('zgłasza błędy pól po polsku', () => {
    expect(
      messagesFor({
        ...EMPTY_RECIPE_FORM,
        fridgeDays: '0',
        ingredients: [{ productId: 'kurczak', quantity: '1,5' }],
      }),
    ).toEqual({
      name: 'Podaj nazwę',
      category: 'Wybierz posiłek',
      prepMinutes: 'Podaj czas przygotowania',
      fridgeDays: 'Musi być większe od 0',
      'ingredients.0.quantity': 'Wpisz liczbę całkowitą',
    });
  });

  it('recipeToFormValues odtwarza przepis', () => {
    const recipe = aRecipe({ fridgeDays: 3, equipment: ['Patelnia', 'Blender'] });
    const values = recipeToFormValues(recipe, [
      anIngredient({ recipeId: recipe.id, productId: 'kurczak', quantity: 200 }),
    ]);
    expect(values).toMatchObject({ equipment: 'Patelnia, Blender', fridgeDays: '3' });
    expect(recipeFormSchema.parse(values)).toMatchObject({
      equipment: recipe.equipment,
      fridgeDays: 3,
      ingredients: [{ productId: 'kurczak', quantity: 200 }],
    });
  });

  it('readQuantity czyta tylko dodatnie liczby całkowite', () => {
    expect(['200', ' 5 ', '0', '1,5', ''].map(readQuantity)).toEqual([
      200,
      5,
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe('saveRecipe', () => {
  it('zapisuje nowy przepis ze składnikami i slugiem z nazwy', async () => {
    const services = await servicesWithProducts();
    const result = await saveRecipe(services, { values: BUTTER });

    expect(result.ok).toBe(true);
    const saved = await services.recipes.getBySlug('butter-chicken');
    expect(saved).toMatchObject({
      name: 'Butter chicken',
      equipment: ['Patelnia', 'Garnek'],
      fridgeDays: 4,
      updatedAt: 1_700_000_000_000,
    });
    const ingredients = await services.recipes.getIngredients(saved?.id ?? '');
    expect(ingredients.map((i) => [i.productId, i.quantity])).toEqual([
      ['kurczak', 250],
      ['ryz', 100],
    ]);
  });

  it('nadaje unikalny slug przy kolizji nazwy', async () => {
    const services = await servicesWithProducts();
    await services.recipes.save(aRecipe({ slug: 'butter-chicken', archivedAt: 1 }));
    const result = await saveRecipe(services, { values: BUTTER });
    expect(result.ok && result.value.slug).toBe('butter-chicken-2');
  });

  it('edycja zachowuje id, slug, archiwizację i id składników, które zostały', async () => {
    const services = await servicesWithProducts();
    const recipe = aRecipe({ id: 'r1', slug: 'stary-slug', archivedAt: 5, fridgeDays: 2 });
    await services.recipes.save(recipe);
    await services.recipes.replaceIngredients('r1', [
      anIngredient({ id: 'ing-kurczak', recipeId: 'r1', productId: 'kurczak', quantity: 100 }),
      anIngredient({ id: 'ing-stary', recipeId: 'r1', productId: 'stary', quantity: 10 }),
    ]);

    const result = await saveRecipe(services, {
      id: 'r1',
      values: {
        ...BUTTER,
        fridgeDays: '',
        ingredients: [
          { productId: 'kurczak', quantity: '300' },
          { productId: 'ryz', quantity: '90' },
        ],
      },
    });

    const saved = await services.recipes.getById('r1');
    expect(result).toEqual({ ok: true, value: saved });
    expect(saved).toMatchObject({ slug: 'stary-slug', name: 'Butter chicken', archivedAt: 5 });
    expect(saved).not.toHaveProperty('fridgeDays');
    const ingredients = await services.recipes.getIngredients('r1');
    expect(ingredients.map((i) => [i.productId, i.quantity, i.id === 'ing-kurczak'])).toEqual([
      ['kurczak', 300, true],
      ['ryz', 90, false],
    ]);
  });

  it('pozwala zostawić zarchiwizowany produkt w składzie', async () => {
    const services = await servicesWithProducts();
    const result = await saveRecipe(services, {
      values: { ...BUTTER, ingredients: [{ productId: 'stary', quantity: '10' }] },
    });
    expect(result.ok).toBe(true);
  });

  it('odrzuca przepis bez składników i nic nie zapisuje', async () => {
    const services = await servicesWithProducts();
    const result = await saveRecipe(services, { values: { ...BUTTER, ingredients: [] } });
    expect(result).toEqual({
      ok: false,
      error: { code: 'RECIPE_INVALID', message: NO_INGREDIENTS },
    });
    expect(await services.recipes.list({ includeArchived: true })).toEqual([]);
  });

  it('odrzuca nieznany produkt i nieistniejący przepis', async () => {
    const services = await servicesWithProducts();
    expect(
      await saveRecipe(services, {
        values: { ...BUTTER, ingredients: [{ productId: 'brak', quantity: '10' }] },
      }),
    ).toMatchObject({ ok: false, error: { code: 'RECIPE_UNKNOWN_PRODUCT' } });
    expect(await saveRecipe(services, { id: 'brak', values: BUTTER })).toMatchObject({
      ok: false,
      error: { code: 'RECIPE_NOT_FOUND' },
    });
    expect(await services.recipes.listAllIngredients()).toEqual([]);
  });
});
