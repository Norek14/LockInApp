import { describe, expect, it } from 'vitest';
import type { Product, RecipeIngredient } from './model';
import { clampServings, scaleIngredients, scaleMacros } from './recipe-scaling';

const product = (id: string, name: string, fields: Partial<Product> = {}): Product => ({
  id,
  slug: id,
  name,
  category: 'meat_fish',
  baseUnit: 'g',
  kcal: 100,
  protein: 20,
  carbs: 0,
  fat: 2,
  packageSize: 1,
  isStaple: false,
  ...fields,
});
const ingredient = (productId: string, quantity: number): RecipeIngredient => ({
  id: `i-${productId}`,
  recipeId: 'butter',
  productId,
  quantity,
});

describe('scaleIngredients', () => {
  const PRODUCTS = [
    product('kurczak', 'Pierś z kurczaka'),
    product('jajko', 'Jajka L', { baseUnit: 'szt', gramsPerPiece: 60 }),
    product('mleko', 'Mleko 2%', { baseUnit: 'ml' }),
  ];

  it('4 porcje z 200 g kurczaka na porcję dają 800 g', () => {
    const [chicken] = scaleIngredients([ingredient('kurczak', 200)], PRODUCTS, 4);
    expect(chicken).toMatchObject({ quantity: 800, grams: 800 });
  });

  it('sztuki skaluje w sztukach i przelicza na gramy, sortuje po nazwie', () => {
    const lines = scaleIngredients(
      [ingredient('mleko', 150), ingredient('kurczak', 200), ingredient('jajko', 2)],
      PRODUCTS,
      3,
    );
    expect(lines.map((l) => [l.product?.name, l.quantity, l.grams])).toEqual([
      ['Jajka L', 6, 360],
      ['Mleko 2%', 450, 450],
      ['Pierś z kurczaka', 600, 600],
    ]);
  });

  it('brakujący produkt zostaje na liście bez gramów', () => {
    expect(scaleIngredients([ingredient('brak', 50)], PRODUCTS, 2)).toEqual([
      { id: 'i-brak', product: undefined, quantity: 100, grams: undefined },
    ]);
  });
});

describe('scaleMacros i clampServings', () => {
  it('makro garnka rośnie liniowo z liczbą porcji', () => {
    expect(scaleMacros({ kcal: 500, protein: 51.6, carbs: 62.4, fat: 3.8 }, 4)).toEqual({
      kcal: 2000,
      protein: 206.4,
      carbs: 249.6,
      fat: 15.2,
    });
  });

  it('ogranicza porcje do 1–20 i liczb całkowitych', () => {
    expect([0, 1, 4.7, 21, Number.NaN].map(clampServings)).toEqual([1, 1, 4, 20, 1]);
  });
});
