import { describe, expect, it } from 'vitest';
import type { PantryStock, Product, RecipeIngredient, ShoppingCheck } from './model';
import { shoppingList, stockCheckItems, type ShoppingSection } from './shopping';

const product = (overrides: Partial<Product> & Pick<Product, 'id'>): Product => ({
  slug: overrides.id,
  name: overrides.id,
  category: 'dry_canned',
  baseUnit: 'g',
  kcal: 100,
  protein: 10,
  carbs: 10,
  fat: 1,
  packageSize: 500,
  isStaple: false,
  ...overrides,
});
const stock = (productId: string, quantity: number, lowFlag = false): PantryStock => ({
  productId,
  quantity,
  lowFlag,
  updatedAt: 0,
});
const ingredient = (recipeId: string, productId: string, quantity: number): RecipeIngredient => ({
  id: `${recipeId}-${productId}`,
  recipeId,
  productId,
  quantity,
});

const PRODUCTS = [
  product({ id: 'kurczak', name: 'Pierś z kurczaka', category: 'meat_fish', packageSize: 500 }),
  product({ id: 'ryz', name: 'Ryż', packageSize: 1000 }),
  product({ id: 'jajka', name: 'Jajka', category: 'dairy_eggs', baseUnit: 'szt', packageSize: 10 }),
  product({ id: 'oliwa', name: 'Oliwa', category: 'sauces_spices', isStaple: true }),
  product({ id: 'sol', name: 'Sól', category: 'sauces_spices', isStaple: true }),
];
const INGREDIENTS = [
  ingredient('butter', 'kurczak', 200),
  ingredient('butter', 'ryz', 100),
  ingredient('butter', 'oliwa', 10),
  ingredient('omlet', 'jajka', 3),
];

const summary = (sections: ShoppingSection[]) =>
  sections.flatMap((s) =>
    s.lines.map((l) => [l.product.id, l.missing, l.packages, l.reason, l.checked]),
  );

function list(
  items: { recipeId: string; portions: number; portionsDone?: number }[],
  stocks: PantryStock[] = [],
  checks: ShoppingCheck[] = [],
) {
  return shoppingList({
    items: items.map((i) => ({ portionsDone: 0, ...i })),
    ingredients: INGREDIENTS,
    products: PRODUCTS,
    stocks,
    checks,
  });
}

describe('shoppingList', () => {
  it('4 porcje butter chicken, 300 g kurczaka: brakuje 500 g → 1 opak.', () => {
    const [meat] = list([{ recipeId: 'butter', portions: 4 }], [stock('kurczak', 300)]);
    expect(meat?.lines[0]).toMatchObject({
      product: { name: 'Pierś z kurczaka' },
      needed: 800,
      inStock: 300,
      missing: 500,
      packages: 1,
    });
  });

  it.each([
    [
      'brak stanu',
      [],
      [
        ['kurczak', 800, 2, 'plan', false],
        ['ryz', 400, 1, 'plan', false],
      ],
    ],
    ['stan wystarczający', [stock('kurczak', 800), stock('ryz', 1000)], []],
    [
      'zaokrąglenie w górę',
      [stock('kurczak', 799)],
      [
        ['kurczak', 1, 1, 'plan', false],
        ['ryz', 400, 1, 'plan', false],
      ],
    ],
  ] as const)('%s', (_name, stocks, expected) => {
    expect(summary(list([{ recipeId: 'butter', portions: 4 }], [...stocks]))).toEqual(expected);
  });

  it('sztuki: 2 omlety × 3 jajka, 4 w lodówce → 2 szt. brakuje, 1 opak. (10 szt.)', () => {
    expect(summary(list([{ recipeId: 'omlet', portions: 2 }], [stock('jajka', 4)]))).toEqual([
      ['jajka', 2, 1, 'plan', false],
    ]);
  });

  it('liczy tylko porcje pozostałe; ugotowany w całości przepis nie trafia na listę', () => {
    expect(summary(list([{ recipeId: 'butter', portions: 4, portionsDone: 4 }]))).toEqual([]);
    expect(
      summary(list([{ recipeId: 'butter', portions: 4, portionsDone: 3 }], [stock('ryz', 1000)])),
    ).toEqual([['kurczak', 200, 1, 'plan', false]]);
  });

  it('staple: tylko z „kończy się”, w swoim dziale, nawet bez planu', () => {
    const sections = list([], [stock('oliwa', 0, true), stock('sol', 0, false)]);
    expect(sections.map((s) => s.category)).toEqual(['sauces_spices']);
    expect(summary(sections)).toEqual([['oliwa', 0, 1, 'low', false]]);
  });

  it('kolejność działów: Mięso, Nabiał, …, Sypkie, Sosy', () => {
    const sections = list(
      [
        { recipeId: 'butter', portions: 1 },
        { recipeId: 'omlet', portions: 1 },
      ],
      [stock('oliwa', 0, true)],
    );
    expect(sections.map((s) => s.category)).toEqual([
      'meat_fish',
      'dairy_eggs',
      'dry_canned',
      'sauces_spices',
    ]);
  });

  it('odhaczone: zapisane opakowania, na dole sekcji, także gdy stan już pokrywa potrzebę', () => {
    const check = (productId: string, packages: number): ShoppingCheck => ({
      id: `c-${productId}`,
      weekPlanId: 'w',
      productId,
      packages,
      checkedAt: 1,
    });
    const products = [...PRODUCTS, product({ id: 'kasza', name: 'Kasza' })];
    const sections = shoppingList({
      items: [{ recipeId: 'butter', portions: 4, portionsDone: 0 }],
      ingredients: [...INGREDIENTS, ingredient('butter', 'kasza', 100)],
      products,
      stocks: [stock('kurczak', 800)],
      checks: [check('ryz', 2), check('kurczak', 1)],
    });
    expect(summary(sections)).toEqual([
      ['kurczak', 0, 1, 'plan', true],
      ['kasza', 400, 1, 'plan', false],
      ['ryz', 400, 2, 'plan', true],
    ]);
  });

  describe('edycja listy (US-7.3)', () => {
    const edited = (productId: string, packages: number, extra: Partial<ShoppingCheck> = {}) =>
      ({
        id: `c-${productId}`,
        weekPlanId: 'w',
        productId,
        packages,
        packagesEdited: true,
        ...extra,
      }) satisfies ShoppingCheck;

    it('ręcznie zmieniona liczba opakowań zastępuje wyliczoną (1 → 2)', () => {
      const sections = list(
        [{ recipeId: 'butter', portions: 4 }],
        [stock('kurczak', 300)],
        [edited('kurczak', 2)],
      );
      expect(summary(sections)[0]).toEqual(['kurczak', 500, 2, 'plan', false]);
    });

    it('zapisane opakowania bez flagi edycji (np. po odznaczeniu) nie zmieniają wyliczenia', () => {
      const plain: ShoppingCheck = {
        id: 'c-kurczak',
        weekPlanId: 'w',
        productId: 'kurczak',
        packages: 3,
      };
      const sections = list(
        [{ recipeId: 'butter', portions: 4 }],
        [stock('kurczak', 300)],
        [plain],
      );
      expect(summary(sections)[0]).toEqual(['kurczak', 500, 1, 'plan', false]);
    });

    it('pozycja dodana ręcznie trafia do działu produktu, także bez planu', () => {
      const banan = product({
        id: 'banan',
        name: 'Banan',
        category: 'produce',
        baseUnit: 'szt',
        packageSize: 6,
      });
      const sections = shoppingList({
        items: [],
        ingredients: INGREDIENTS,
        products: [...PRODUCTS, banan],
        stocks: [],
        checks: [edited('banan', 1, { manual: true })],
      });
      expect(sections.map((s) => s.category)).toEqual(['produce']);
      expect(summary(sections)).toEqual([['banan', 0, 1, 'manual', false]]);
    });

    it('ręcznie dodany produkt, który jest już w planie, zostaje pozycją z planu', () => {
      const sections = list(
        [{ recipeId: 'butter', portions: 4 }],
        [],
        [edited('kurczak', 3, { manual: true })],
      );
      expect(summary(sections)[0]).toEqual(['kurczak', 800, 3, 'plan', false]);
    });

    it('odhaczona ręczna pozycja zostaje na liście jako kupiona', () => {
      const sections = list([], [], [edited('ryz', 2, { manual: true, checkedAt: 5 })]);
      expect(summary(sections)).toEqual([['ryz', 0, 2, 'manual', true]]);
    });
  });
});

describe('stockCheckItems (US-4.4)', () => {
  it('produkty potrzebne w planie, bez staple, działami sklepu; ze stanem i potrzebą', () => {
    const items = stockCheckItems({
      items: [
        { recipeId: 'butter', portions: 4, portionsDone: 1 },
        { recipeId: 'omlet', portions: 2, portionsDone: 2 },
      ],
      ingredients: INGREDIENTS,
      products: PRODUCTS,
      stocks: [stock('ryz', 500), stock('kurczak', -5)],
    });
    expect(items.map((i) => [i.product.id, i.needed, i.inStock])).toEqual([
      ['kurczak', 600, 0],
      ['ryz', 300, 500],
    ]);
  });
});
