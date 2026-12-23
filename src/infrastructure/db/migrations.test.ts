import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { anActivity, anExercise, aProduct } from '../../application/testing/fixtures';
import type { Product } from '../../domain/model';
import { LockInDb } from './lockin-db';
import { schemaVersions, type SchemaVersion } from './schema';

/**
 * SZABLON testu migracji. Przy dodaniu wersji N+1 do `schemaVersions`:
 * 1. otwórz bazę z wersjami <= N i zapisz dane w starym kształcie,
 * 2. zamknij ją i otwórz z pełną listą `schemaVersions`,
 * 3. sprawdź, że wszystkie rekordy są dostępne i przekształcone.
 * Poniżej przykład na hipotetycznej wersji 2 (nowy indeks + pole wyliczone w upgrade).
 */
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

describe('migracje schematu', () => {
  it('schemat v1 ma wersje rosnące i zaczyna od 1', () => {
    const versions = schemaVersions.map((v) => v.version);
    expect(versions[0]).toBe(1);
    expect([...versions].sort((a, b) => a - b)).toEqual(versions);
  });

  it('v1 → v2 (siłownia): dane kuchni bez zmian, nowe tabele puste i gotowe do zapisu', async () => {
    const name = 'lockin-migration-gym';
    const before = new LockInDb(
      name,
      schemaVersions.filter((v) => v.version === 1),
    );
    const product = aProduct({ name: 'Łosoś' });
    await before.products.add(product);
    await before.settings.put({ key: 'mealsPerDay', value: 4 });
    before.close();

    const after = new LockInDb(
      name,
      schemaVersions.filter((v) => v.version <= 2),
    );
    await after.open();

    expect(after.verno).toBe(2);
    expect(await after.products.toArray()).toEqual([product]);
    expect((await after.settings.get('mealsPerDay'))?.value).toBe(4);
    for (const table of [
      after.exercises,
      after.workoutTemplates,
      after.workouts,
      after.workoutSets,
    ]) {
      expect(await table.count()).toBe(0);
    }
    const exercise = anExercise();
    await after.exercises.add(exercise);
    expect(await after.exercises.get(exercise.id)).toEqual(exercise);

    await after.delete();
  });

  it('v2 → v3 (aktywności): siłownia bez zmian, nowa tabela gotowa do zapisu', async () => {
    const name = 'lockin-migration-activities';
    const before = new LockInDb(
      name,
      schemaVersions.filter((v) => v.version <= 2),
    );
    const exercise = anExercise();
    await before.exercises.add(exercise);
    before.close();

    const after = new LockInDb(
      name,
      schemaVersions.filter((v) => v.version <= 3),
    );
    await after.open();

    expect(after.verno).toBe(3);
    expect(await after.exercises.toArray()).toEqual([exercise]);
    expect(await after.activities.count()).toBe(0);
    const activity = anActivity();
    await after.activities.add(activity);
    expect(await after.activities.get(activity.id)).toEqual(activity);

    await after.delete();
  });

  it('przykład z upgrade: migracja wykonuje się automatycznie, dane zostają zachowane', async () => {
    const name = 'lockin-migration-v1-v2';
    const v1 = schemaVersions.filter((v) => v.version === 1);

    const before = new LockInDb(name, v1);
    const products = [aProduct({ name: 'Łosoś' }), aProduct({ name: 'Ryż' })];
    await before.products.bulkAdd(products);
    await before.settings.put({ key: 'importVersion', value: '2026-12' });
    before.close();

    const after = new LockInDb(name, [...v1, exampleV2]);
    await after.open();

    expect(after.verno).toBe(2);
    const migrated = await after.products.orderBy('id').toArray();
    expect(migrated).toEqual([
      { ...products[0], searchName: 'łosoś' },
      { ...products[1], searchName: 'ryż' },
    ]);
    expect((await after.settings.get('importVersion'))?.value).toBe('2026-12');

    await after.delete();
  });
});
