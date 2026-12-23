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
  // Moduł siłowni (US-10.1): tylko nowe tabele, dane kuchni bez zmian.
  {
    version: 2,
    stores: {
      exercises: 'id, &slug',
      workoutTemplates: 'id',
      workouts: 'id, startedAt',
      workoutSets: 'id, workoutId, exerciseId',
    },
  },
  // Koszykówka i tlen (US-10.13): nowa tabela, reszta bez zmian.
  {
    version: 3,
    stores: { activities: 'id, date' },
  },
];
