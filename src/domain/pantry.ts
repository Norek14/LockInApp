import type { BaseUnit, PantryStock, Product } from './model';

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
