import type { Transaction } from 'dexie';

export interface SchemaVersion {
  readonly version: number;
  /** Definicje indeksów Dexie; `null` usuwa tabelę. Pierwszy indeks = klucz główny. */
  readonly stores: Readonly<Record<string, string | null>>;
  /** Migracja danych z poprzedniej wersji. */
  readonly upgrade?: (tx: Transaction) => Promise<void>;
}

/**
 * Historia schematu — wyłącznie dopisujemy nowe wersje, nigdy nie edytujemy istniejących.
 * Każda nowa wersja wymaga testu migracji (szablon w `migrations.test.ts`).
 *
 * Uwaga: IndexedDB nie indeksuje wartości boolean, więc `pantryStock.lowFlag`
 * jest filtrowane w pamięci zamiast przez indeks.
 */
export const schemaVersions: readonly SchemaVersion[] = [
  {
    version: 1,
    stores: {
      products: 'id, &slug, name, category',
      recipes: 'id, &slug, category, archivedAt',
      recipeIngredients: 'id, recipeId, productId, &[recipeId+productId]',
      pantryStock: 'productId',
      stockMovements: 'id, productId, batchId, createdAt',
      weekPlans: 'id, &weekStart',
      weekPlanItems: 'id, weekPlanId, &[weekPlanId+recipeId]',
      shoppingChecks: 'id, weekPlanId, &[weekPlanId+productId]',
      settings: 'key',
    },
  },
];
