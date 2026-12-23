import type {
  BackupStore,
  BackupTables,
  RawBackupTables,
  SettingEntry,
} from '../../application/ports';
import { unwrapBulkError } from './bulk-error';
import { LockInDb } from './lockin-db';

let tempCounter = 0;

/** Kopie zapasowe na Dexie: zrzut i odtworzenie wszystkich tabel w jednej transakcji. */
export function createDexieBackupStore(db: LockInDb): BackupStore {
  const versions = db.schemaHistory;
  const schemaVersion = Math.max(...versions.map((v) => v.version));

  return {
    schemaVersion,

    readAll: () =>
      db.transaction('r', db.tables, async (): Promise<BackupTables> => ({
        products: await db.products.toArray(),
        recipes: await db.recipes.toArray(),
        recipeIngredients: await db.recipeIngredients.toArray(),
        pantryStock: await db.pantryStock.toArray(),
        stockMovements: await db.stockMovements.toArray(),
        weekPlans: await db.weekPlans.toArray(),
        weekPlanItems: await db.weekPlanItems.toArray(),
        shoppingChecks: await db.shoppingChecks.toArray(),
        settings: (await db.settings.toArray()) as SettingEntry[],
        exercises: await db.exercises.toArray(),
        workoutTemplates: await db.workoutTemplates.toArray(),
        workouts: await db.workouts.toArray(),
        workoutSets: await db.workoutSets.toArray(),
        activities: await db.activities.toArray(),
      })),

    /**
     * Dane ze starszej wersji zapisujemy w tymczasowej bazie o tamtym schemacie i otwieramy ją
     * z pełną historią — Dexie wykonuje te same `upgrade`, co przy aktualizacji aplikacji.
     */
    async migrate(fromVersion, tables) {
      if (fromVersion === schemaVersion) return tables;
      const name = `${db.name}-restore-${String(Date.now())}-${String(++tempCounter)}`;
      const old = new LockInDb(
        name,
        versions.filter((v) => v.version <= fromVersion),
      );
      try {
        await old.transaction('rw', old.tables, async () => {
          for (const table of old.tables) {
            const rows = tables[table.name];
            if (rows) await table.bulkAdd([...rows]);
          }
        });
        old.close();

        const upgraded = new LockInDb(name, versions);
        await upgraded.open();
        const result: Record<string, unknown[]> = {};
        for (const table of upgraded.tables) result[table.name] = await table.toArray();
        upgraded.close();
        return result satisfies RawBackupTables;
      } finally {
        old.close();
        await LockInDb.delete(name);
      }
    },

    replaceAll: (data) =>
      db
        .transaction('rw', db.tables, async () => {
          for (const table of db.tables) await table.clear();
          await db.products.bulkAdd([...data.products]);
          await db.recipes.bulkAdd([...data.recipes]);
          await db.recipeIngredients.bulkAdd([...data.recipeIngredients]);
          await db.pantryStock.bulkAdd([...data.pantryStock]);
          await db.stockMovements.bulkAdd([...data.stockMovements]);
          await db.weekPlans.bulkAdd([...data.weekPlans]);
          await db.weekPlanItems.bulkAdd([...data.weekPlanItems]);
          await db.shoppingChecks.bulkAdd([...data.shoppingChecks]);
          await db.settings.bulkAdd([...data.settings]);
          await db.exercises.bulkAdd([...data.exercises]);
          await db.workoutTemplates.bulkAdd([...data.workoutTemplates]);
          await db.workouts.bulkAdd([...data.workouts]);
          await db.workoutSets.bulkAdd([...data.workoutSets]);
          await db.activities.bulkAdd([...data.activities]);
        })
        .catch(unwrapBulkError),
  };
}
