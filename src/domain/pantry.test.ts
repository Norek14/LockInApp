import { describe, expect, it } from 'vitest';
import type { PantryStock, Product, RecipeIngredient } from './model';
import {
  checkConsumption,
  formatQuantity,
  missingIngredients,
  missingText,
  pantryEntries,
  recipeConsumption,
} from './pantry';

const product = (id: string, isStaple = false) => ({ id, isStaple }) as Product;
const stock = (productId: string, quantity: number, lowFlag = false): PantryStock => ({
  productId,
  quantity,
  lowFlag,
  updatedAt: 0,
});

describe('pantryEntries', () => {
  it('łączy produkty ze stanem; brak wpisu = pusty', () => {
    const entries = pantryEntries(
      [product('jajka'), product('skyr'), product('sol', true), product('olej', true)],
      [stock('jajka', 6), stock('olej', 0, true), stock('sol', 0)],
    );
    expect(entries.map(({ product: p, ...rest }) => ({ id: p.id, ...rest }))).toEqual([
      { id: 'jajka', quantity: 6, low: false, empty: false },
      { id: 'skyr', quantity: 0, low: false, empty: true },
      { id: 'sol', quantity: 0, low: false, empty: false },
      { id: 'olej', quantity: 0, low: true, empty: false },
    ]);
  });
});

describe('formatQuantity', () => {
  it.each([
    [1200, 'g', '1,2 kg'],
    [1250, 'g', '1,25 kg'],
    [1000, 'g', '1 kg'],
    [450, 'g', '450 g'],
    [0, 'g', '0 g'],
    [750, 'ml', '750 ml'],
    [1500, 'ml', '1,5 l'],
    [6, 'szt', '6 szt.'],
    [1200, 'szt', '1200 szt.'],
  ] as const)('%d %s → %s', (quantity, unit, expected) => {
    expect(formatQuantity(quantity, unit)).toBe(expected);
  });
});

describe('recipeConsumption', () => {
  const ingredient = (productId: string, quantity: number): RecipeIngredient => ({
    id: `i-${productId}`,
    recipeId: 'butter',
    productId,
    quantity,
  });

  it('mnoży ilości przez porcje i pomija produkty „zawsze w domu” oraz nieznane', () => {
    expect(
      recipeConsumption(
        [ingredient('kurczak', 200), ingredient('oliwa', 10), ingredient('usuniety', 5)],
        [product('kurczak'), product('oliwa', true)],
        4,
      ),
    ).toEqual([{ productId: 'kurczak', quantity: 800 }]);
  });
});

describe('checkConsumption', () => {
  it('liczy braki względem stanu', () => {
    expect(
      checkConsumption(
        [
          { productId: 'kurczak', quantity: 800 },
          { productId: 'ryz', quantity: 400 },
          { productId: 'jajka', quantity: 2 },
        ],
        [stock('kurczak', 1000), stock('ryz', 300)],
      ),
    ).toEqual([
      { productId: 'kurczak', quantity: 800, available: 1000, missing: 0 },
      { productId: 'ryz', quantity: 400, available: 300, missing: 100 },
      { productId: 'jajka', quantity: 2, available: 0, missing: 2 },
    ]);
  });
});

describe('missingIngredients (US-5.4)', () => {
  const named = (id: string, name: string, extra: Partial<Product> = {}) =>
    ({ id, name, baseUnit: 'g', isStaple: false, ...extra }) as Product;
  const products = [
    named('kurczak', 'Pierś z kurczaka'),
    named('ryz', 'Ryż'),
    named('oliwa', 'Oliwa', { isStaple: true }),
  ];
  const ingredients: RecipeIngredient[] = [
    { id: 'a', recipeId: 'r', productId: 'ryz', quantity: 50 },
    { id: 'b', recipeId: 'r', productId: 'kurczak', quantity: 200 },
    { id: 'c', recipeId: 'r', productId: 'oliwa', quantity: 10 },
  ];

  it('300 g kurczaka, przepis 800 g na 4 porcje → „Brakuje: Pierś z kurczaka 500 g”', () => {
    const missing = missingIngredients(ingredients, products, 4, [
      stock('kurczak', 300),
      stock('ryz', 1000),
    ]);
    expect(missing.map((m) => [m.product.id, m.missing])).toEqual([['kurczak', 500]]);
    expect(missingText(missing)).toBe('Brakuje: Pierś z kurczaka 500 g');
  });

  it('kilka braków alfabetycznie; staple nigdy; pełny stan → pusto', () => {
    const missing = missingIngredients(ingredients, products, 4, []);
    expect(missingText(missing)).toBe('Brakuje: Pierś z kurczaka 800 g, Ryż 200 g');
    expect(
      missingIngredients(ingredients, products, 1, [stock('kurczak', 200), stock('ryz', 50)]),
    ).toEqual([]);
  });
});
