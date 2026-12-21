import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { aProduct } from '../../application/testing/fixtures';
import type { Product } from '../../domain/model';
import { createDexieBackupStore } from './dexie-backup-store';
import { LockInDb } from './lockin-db';
import { schemaVersions, type SchemaVersion } from './schema';

/** Hipotetyczna v2 (jak w `migrations.test.ts`): pole wyliczane w `upgrade`. */
const exampleV2: SchemaVersion = {
  version: 2,
  stores: { products: 'id, &slug, name, category, isStaple' },
  upgrade: async (tx) => {
    await tx
      .table<Product & { searchName?: string }>('products')
      .toCollection()
      .modify((p) => {
        p.searchName = p.name.toLocaleLowerCase('pl');
      });
  },
};

const opened: LockInDb[] = [];
afterEach(async () => {
  for (const db of opened.splice(0)) await db.delete();
});

describe('DexieBackupStore.migrate', () => {
  it('kopia z v1 → dane po migracjach bieżącego schematu (v2), bez śladu bazy tymczasowej', async () => {
    const db = new LockInDb('lockin-backup-migrate', [...schemaVersions, exampleV2]);
    opened.push(db);
    const store = createDexieBackupStore(db);
    const product = aProduct({ name: 'Łosoś' });

    const migrated = await store.migrate(1, {
      products: [product],
      settings: [{ key: 'mealsPerDay', value: 4 }],
    });

    expect(store.schemaVersion).toBe(2);
    expect(migrated.products).toEqual([{ ...product, searchName: 'łosoś' }]);
    expect(migrated.settings).toEqual([{ key: 'mealsPerDay', value: 4 }]);
    expect(migrated.recipes).toEqual([]);
    expect((await Dexie.getDatabaseNames()).filter((n) => n.includes('restore'))).toEqual([]);
  });

  it('dane niepasujące do starego schematu (duplikat slugu) → odrzucenie', async () => {
    const db = new LockInDb('lockin-backup-migrate-bad', [...schemaVersions, exampleV2]);
    opened.push(db);
    const store = createDexieBackupStore(db);

    await expect(
      store.migrate(1, { products: [aProduct({ slug: 'a' }), aProduct({ slug: 'a' })] }),
    ).rejects.toThrow();
    expect((await Dexie.getDatabaseNames()).filter((n) => n.includes('restore'))).toEqual([]);
  });
});
