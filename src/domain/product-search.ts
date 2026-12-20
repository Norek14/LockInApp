import type { Product, ProductCategory } from './model';
import { matchesQuery } from './search';

export interface ProductFilter {
  readonly query?: string;
  readonly category?: ProductCategory;
}

/** Produkty pasujące do wyszukiwania i działu, alfabetycznie po polsku. */
export function filterProducts(products: readonly Product[], filter: ProductFilter): Product[] {
  return products
    .filter((p) => filter.category === undefined || p.category === filter.category)
    .filter((p) => matchesQuery(p.name, filter.query ?? ''))
    .sort((a, b) => a.name.localeCompare(b.name, 'pl'));
}
