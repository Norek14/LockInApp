import type { Id, Timestamp } from './common';

export type BaseUnit = 'g' | 'ml' | 'szt';

export interface Product {
  readonly id: Id;
  /** Klucz naturalny importu — unikalny, stabilny między importami. */
  readonly slug: string;
  readonly name: string;
  /** Kategoria = dział sklepu (grupowanie listy zakupów). */
  readonly category: string;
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
  readonly packageLabel: string;
  /** Produkt „zawsze w domu”: bez liczenia ilości, tylko flaga „kończy się”. */
  readonly isStaple: boolean;
  readonly archivedAt?: Timestamp;
}
