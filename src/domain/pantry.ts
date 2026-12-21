import type { BaseUnit, Id, PantryStock, Product, RecipeIngredient } from './model';

/** Produkt ze stanem spiżarni (US-4.1). */
export interface PantryEntry {
  readonly product: Product;
  /** Ilość w jednostce bazowej; dla „zawsze w domu” nieliczona (0). */
  readonly quantity: number;
  /** „Kończy się” — tylko produkty „zawsze w domu”. */
  readonly low: boolean;
  /** Pusty = nie „zawsze w domu” i stan 0 — ukryty za „Pokaż puste”. */
  readonly empty: boolean;
}

/** Łączy produkty ze stanem; produkt bez wpisu w `pantryStock` ma stan 0. */
export function pantryEntries(
  products: readonly Product[],
  stocks: readonly PantryStock[],
): PantryEntry[] {
  const byProduct = new Map(stocks.map((s) => [s.productId, s]));
  return products.map((product) => {
    const stock = byProduct.get(product.id);
    const quantity = product.isStaple ? 0 : Math.max(0, stock?.quantity ?? 0);
    return {
      product,
      quantity,
      low: product.isStaple && (stock?.lowFlag ?? false),
      empty: !product.isStaple && quantity === 0,
    };
  });
}

const format = (value: number, digits: number) =>
  value.toLocaleString('pl', { maximumFractionDigits: digits });

/** Ilość w czytelnej jednostce: 1200 g → „1,2 kg”, 750 ml → „750 ml”, 6 szt → „6 szt.”. */
export function formatQuantity(quantity: number, unit: BaseUnit): string {
  if (unit === 'szt') return `${format(quantity, 0)} szt.`;
  const big = unit === 'g' ? 'kg' : 'l';
  if (Math.abs(quantity) >= 1000) return `${format(quantity / 1000, 2)} ${big}`;
  return `${format(quantity, 0)} ${unit}`;
}

export interface Consumption {
  readonly productId: Id;
  /** Ilość do zdjęcia ze stanu w jednostce bazowej (int, > 0). */
  readonly quantity: number;
}

/**
 * Co zejdzie ze spiżarni po ugotowaniu/zjedzeniu `portions` porcji przepisu (US-4.3, US-5.x).
 * Produkty „zawsze w domu” są pomijane — ich stanu nie liczymy; nieznane produkty też.
 */
export function recipeConsumption(
  ingredients: readonly RecipeIngredient[],
  products: readonly Product[],
  portions: number,
): Consumption[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  return ingredients.flatMap(({ productId, quantity }) => {
    const product = byId.get(productId);
    const total = quantity * portions;
    return product && !product.isStaple && total > 0 ? [{ productId, quantity: total }] : [];
  });
}

export interface ConsumptionLine extends Consumption {
  /** Stan w spiżarni przed zużyciem. */
  readonly available: number;
  /** Ile brakuje (stan zostanie przycięty do 0). */
  readonly missing: number;
}

/** Zestawia zużycie ze stanem: czego zabraknie (US-5.1; pełne ostrzeżenie — US-5.4). */
export function checkConsumption(
  consumption: readonly Consumption[],
  stocks: readonly PantryStock[],
): ConsumptionLine[] {
  const byProduct = new Map(stocks.map((s) => [s.productId, s.quantity]));
  return consumption.map((c) => {
    const available = Math.max(0, byProduct.get(c.productId) ?? 0);
    return { ...c, available, missing: Math.max(0, c.quantity - available) };
  });
}

export interface MissingIngredient {
  readonly product: Product;
  /** Ile brakuje w jednostce bazowej (> 0). */
  readonly missing: number;
}

/**
 * Czego zabraknie do ugotowania `portions` porcji (US-5.4) — alfabetycznie po nazwie.
 * Produkty „zawsze w domu” nie są liczone, więc nigdy nie brakuje.
 */
export function missingIngredients(
  ingredients: readonly RecipeIngredient[],
  products: readonly Product[],
  portions: number,
  stocks: readonly PantryStock[],
): MissingIngredient[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  return checkConsumption(recipeConsumption(ingredients, products, portions), stocks)
    .flatMap(({ productId, missing }) => {
      const product = byId.get(productId);
      return product && missing > 0 ? [{ product, missing }] : [];
    })
    .sort((a, b) => a.product.name.localeCompare(b.product.name, 'pl'));
}

/** „Brakuje: Pierś z kurczaka 500 g, Ryż 100 g”. */
export const missingText = (items: readonly MissingIngredient[]): string =>
  `Brakuje: ${items.map(({ product, missing }) => `${product.name} ${formatQuantity(missing, product.baseUnit)}`).join(', ')}`;
