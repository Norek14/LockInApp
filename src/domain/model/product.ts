import type { Id, Timestamp } from './common';

export const BASE_UNITS = ['g', 'ml', 'szt'] as const;
export type BaseUnit = (typeof BASE_UNITS)[number];

/** Kategoria = dział sklepu (grupowanie listy zakupów). */
export const PRODUCT_CATEGORIES = [
  'meat_fish',
  'dairy_eggs',
  'bakery',
  'produce',
  'frozen',
  'dry_canned',
  'sauces_spices',
] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export interface Product {
  readonly id: Id;
  /** Klucz naturalny importu — unikalny, stabilny między importami. */
  readonly slug: string;
  readonly name: string;
  readonly category: ProductCategory;
  readonly baseUnit: BaseUnit;
  /** Dla `szt`: masa jednej sztuki w g, potrzebna do liczenia makro. */
  readonly gramsPerPiece?: number;
  /** Wartości odżywcze na 100 g (lub 100 ml) jednostki bazowej. */
  readonly kcal: number;
  readonly protein: number;
  readonly carbs: number;
  readonly fat: number;
  /** Wielkość opakowania w jednostce bazowej (int). */
  readonly packageSize: number;
  readonly packageLabel?: string;
  /** Produkt „zawsze w domu”: bez liczenia ilości, tylko flaga „kończy się”. */
  readonly isStaple: boolean;
  readonly archivedAt?: Timestamp;
}
