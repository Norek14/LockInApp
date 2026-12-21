import type {
  Id,
  PantryStock,
  Product,
  ProductCategory,
  RecipeIngredient,
  ShoppingCheck,
  WeekPlanItem,
} from './model';

/** Kolejność działów na liście zakupów (US-7.1) — trasa po sklepie, inna niż w spiżarni. */
export const SHOPPING_CATEGORY_ORDER: readonly ProductCategory[] = [
  'meat_fish',
  'dairy_eggs',
  'bakery',
  'produce',
  'frozen',
  'dry_canned',
  'sauces_spices',
];

export interface ShoppingLine {
  readonly product: Product;
  /**
   * `plan` = brakuje do planu; `low` = „zawsze w domu” z flagą „kończy się”;
   * `manual` = dodane ręcznie spoza planu (US-7.3).
   */
  readonly reason: 'plan' | 'low' | 'manual';
  /** Potrzebne na porcje pozostałe w planie (jednostka bazowa). */
  readonly needed: number;
  readonly inStock: number;
  /** Ile brakuje (needed − stan, min. 0). */
  readonly missing: number;
  /** Opakowania do kupienia: z odhaczenia albo ręcznej zmiany, inaczej wyliczone z braku. */
  readonly packages: number;
  readonly checked: boolean;
}

export interface ShoppingSection {
  readonly category: ProductCategory;
  readonly lines: readonly ShoppingLine[];
}

export interface ShoppingInput {
  readonly items: readonly Pick<WeekPlanItem, 'recipeId' | 'portions' | 'portionsDone'>[];
  readonly ingredients: readonly RecipeIngredient[];
  readonly products: readonly Product[];
  readonly stocks: readonly PantryStock[];
  readonly checks?: readonly ShoppingCheck[];
}

/**
 * Ile produktów (bez „zawsze w domu”) potrzeba na porcje pozostałe w planie:
 * Σ(porcje pozostałe × ilość na porcję), w jednostce bazowej.
 */
export function plannedNeeds({
  items,
  ingredients,
  products,
}: Pick<ShoppingInput, 'items' | 'ingredients' | 'products'>): Map<Id, number> {
  const productById = new Map(products.map((p) => [p.id, p]));
  const remaining = new Map<Id, number>();
  for (const item of items) {
    const left = Math.max(0, item.portions - item.portionsDone);
    if (left > 0) remaining.set(item.recipeId, (remaining.get(item.recipeId) ?? 0) + left);
  }
  const needed = new Map<Id, number>();
  for (const ingredient of ingredients) {
    const portions = remaining.get(ingredient.recipeId) ?? 0;
    const product = productById.get(ingredient.productId);
    if (portions === 0 || !product || product.isStaple) continue;
    needed.set(product.id, (needed.get(product.id) ?? 0) + portions * ingredient.quantity);
  }
  return needed;
}

export interface StockCheckItem {
  readonly product: Product;
  /** Potrzebne na porcje pozostałe w planie. */
  readonly needed: number;
  /** Stan w spiżarni według aplikacji. */
  readonly inStock: number;
}

/**
 * Produkty do „Kontroli przed zakupami” (US-4.4): potrzebne w planie, bez „zawsze w domu”,
 * w kolejności działów sklepu, potem alfabetycznie.
 */
export function stockCheckItems(
  input: Pick<ShoppingInput, 'items' | 'ingredients' | 'products' | 'stocks'>,
): StockCheckItem[] {
  const needed = plannedNeeds(input);
  const stockById = new Map(input.stocks.map((s) => [s.productId, s.quantity]));
  const order = (p: Product) => SHOPPING_CATEGORY_ORDER.indexOf(p.category);
  return input.products
    .filter((p) => (needed.get(p.id) ?? 0) > 0)
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name, 'pl'))
    .map((product) => ({
      product,
      needed: needed.get(product.id) ?? 0,
      inStock: Math.max(0, stockById.get(product.id) ?? 0),
    }));
}

/**
 * Lista zakupów liczona w locie: potrzeba = Σ(porcje pozostałe × ilość na porcję) − stan,
 * w pełnych opakowaniach; plus staple z „kończy się” i pozycje dodane ręcznie. Odhaczone
 * pozycje zostają na liście z zapisaną liczbą opakowań (po zakupie stan rośnie, a pozycja
 * ma nie znikać); ręcznie zmieniona liczba opakowań zastępuje wyliczoną.
 */
export function shoppingList({
  items,
  ingredients,
  products,
  stocks,
  checks = [],
}: ShoppingInput): ShoppingSection[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const stockById = new Map(stocks.map((s) => [s.productId, s]));
  const checkById = new Map(checks.map((c) => [c.productId, c]));

  const needed = plannedNeeds({ items, ingredients, products });

  const lines = new Map<Id, ShoppingLine>();
  const checkedLine = (line: Omit<ShoppingLine, 'checked'>): ShoppingLine => {
    const check = checkById.get(line.product.id);
    if (check?.checkedAt !== undefined) return { ...line, packages: check.packages, checked: true };
    return check?.packagesEdited
      ? { ...line, packages: check.packages, checked: false }
      : { ...line, checked: false };
  };
  for (const [productId, need] of needed) {
    const product = productById.get(productId);
    if (!product) continue;
    const inStock = Math.max(0, stockById.get(productId)?.quantity ?? 0);
    const missing = Math.max(0, need - inStock);
    const packages = Math.ceil(missing / Math.max(1, product.packageSize));
    const line = checkedLine({ product, reason: 'plan', needed: need, inStock, missing, packages });
    if (line.packages > 0) lines.set(productId, line);
  }
  for (const product of products) {
    if (!product.isStaple || product.archivedAt !== undefined) continue;
    if (!stockById.get(product.id)?.lowFlag && checkById.get(product.id)?.checkedAt === undefined) {
      continue;
    }
    lines.set(
      product.id,
      checkedLine({ product, reason: 'low', needed: 0, inStock: 0, missing: 0, packages: 1 }),
    );
  }
  // Dodane ręcznie, których nie ma z planu ani „kończy się”.
  for (const check of checks) {
    const product = productById.get(check.productId);
    if (!check.manual || !product || lines.has(product.id)) continue;
    lines.set(
      product.id,
      checkedLine({
        product,
        reason: 'manual',
        needed: 0,
        inStock: Math.max(0, stockById.get(product.id)?.quantity ?? 0),
        missing: 0,
        packages: check.packages,
      }),
    );
  }
  // Odhaczone, których już nie ma w potrzebach (np. po zakupie stan pokrywa plan).
  for (const check of checks) {
    const product = productById.get(check.productId);
    if (check.checkedAt === undefined || !product || lines.has(product.id)) continue;
    lines.set(product.id, {
      product,
      reason: product.isStaple ? 'low' : 'plan',
      needed: needed.get(product.id) ?? 0,
      inStock: Math.max(0, stockById.get(product.id)?.quantity ?? 0),
      missing: 0,
      packages: check.packages,
      checked: true,
    });
  }

  return SHOPPING_CATEGORY_ORDER.map((category) => ({
    category,
    lines: [...lines.values()]
      .filter((l) => l.product.category === category)
      // Odhaczone na dół sekcji, w obu grupach alfabetycznie.
      .sort(
        (a, b) =>
          Number(a.checked) - Number(b.checked) ||
          a.product.name.localeCompare(b.product.name, 'pl'),
      ),
  })).filter((s) => s.lines.length > 0);
}
