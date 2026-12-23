import { describe, expect, it, vi } from 'vitest';
import type { AppServices } from '../services';
import {
  aMovement,
  anIngredient,
  aProduct,
  aRecipe,
  aShoppingCheck,
  aStock,
  aWeekPlan,
  aWeekPlanItem,
  aWorkout,
} from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { BACKUP_FORMAT } from './backup-file';
import { exportBackup } from './export-backup';
import { readBackup, restoreBackup } from './restore-backup';

const EXPORTED_AT = 1_700_000_000_000;

/** Baza z co najmniej jednym rekordem w każdej tabeli. */
async function seed(services: AppServices) {
  const product = aProduct({ slug: 'jajko', baseUnit: 'szt', gramsPerPiece: 60 });
  const staple = aProduct({ slug: 'oliwa', isStaple: true, archivedAt: 5 });
  const recipe = aRecipe({ slug: 'omlet', fridgeDays: 2, equipment: ['Patelnia'] });
  const plan = aWeekPlan();
  await services.products.saveMany([product, staple]);
  await services.recipes.save(recipe);
  await services.recipes.replaceIngredients(recipe.id, [
    anIngredient({ recipeId: recipe.id, productId: product.id, quantity: 3 }),
  ]);
  await services.pantryStock.save(aStock({ productId: product.id, quantity: 10 }));
  await services.pantryStock.save(aStock({ productId: staple.id, quantity: 0, lowFlag: true }));
  await services.stockMovements.append([
    aMovement({ productId: product.id, delta: 10, refId: 'check-1' }),
  ]);
  await services.weekPlans.save(plan);
  await services.weekPlans.saveItem(
    aWeekPlanItem({ weekPlanId: plan.id, recipeId: recipe.id, portionsDone: 1 }),
  );
  await services.shoppingChecks.save(
    aShoppingCheck({ weekPlanId: plan.id, productId: product.id, checkedAt: 7 }),
  );
  await services.settings.set('macroTargets', { kcal: 2400, protein: 180, carbs: 260, fat: 70 });
  await services.settings.set('mealsPerDay', 4);
  await services.settings.set('importVersion', '2026-12');
}

async function exportedFile(services: AppServices): Promise<string> {
  let content = '';
  await exportBackup({
    ...services,
    files: {
      save: (file) => {
        content = file.content;
        return Promise.resolve('saved');
      },
    },
  });
  return content;
}

const backupJson = (tables: Record<string, unknown[]>, overrides: object = {}) =>
  JSON.stringify({
    format: BACKUP_FORMAT,
    schemaVersion: 1,
    exportedAt: EXPORTED_AT,
    tables,
    ...overrides,
  });

describe('readBackup + restoreBackup', () => {
  it('eksport → wyczyszczenie → przywrócenie daje identyczne dane', async () => {
    const services = createTestServices();
    await seed(services);
    const file = await exportedFile(services);
    const before = await services.backup.readAll();

    await services.backup.replaceAll({
      products: [],
      recipes: [],
      recipeIngredients: [],
      pantryStock: [],
      stockMovements: [],
      weekPlans: [],
      weekPlanItems: [],
      shoppingChecks: [],
      settings: [],
      exercises: [],
      workoutTemplates: [],
      workouts: [],
      workoutSets: [],
      activities: [],
    });
    const backup = await readBackup(services, file);
    if (!backup.ok) throw new Error(backup.error.message);
    expect(await restoreBackup(services, backup.value)).toEqual({ ok: true, value: undefined });

    expect(await services.backup.readAll()).toEqual(before);
    expect(backup.value).toMatchObject({
      exportedAt: EXPORTED_AT,
      schemaVersion: services.backup.schemaVersion,
    });
  });

  it('przywrócenie zastępuje bieżące dane, data kopii = chwila eksportu', async () => {
    const source = createTestServices();
    await seed(source);
    const file = await exportedFile(source);
    const target = createTestServices();
    await target.products.save(aProduct({ slug: 'tylko-tutaj' }));
    await target.settings.set('lastBackupAt', 1);

    const backup = await readBackup(target, file);
    if (!backup.ok) throw new Error(backup.error.message);
    await restoreBackup(target, backup.value);

    expect(await target.products.getBySlug('tylko-tutaj')).toBeUndefined();
    expect((await target.products.list({ includeArchived: true })).map((p) => p.slug)).toEqual([
      'jajko',
      'oliwa',
    ]);
    expect(await target.settings.get('lastBackupAt')).toBe(EXPORTED_AT);
  });

  it.each([
    ['niepoprawny JSON', '{"format": '],
    ['obcy JSON', JSON.stringify({ products: [] })],
    ['tablica JSON', '[1, 2]'],
    ['plik CSV', 'slug,name\nryz,Ryż'],
    ['inny format', JSON.stringify({ format: 'fitatu-export' })],
  ])('%s → „To nie jest plik kopii LockIn”', async (_, text) => {
    expect(await readBackup(createTestServices(), text)).toEqual({
      ok: false,
      error: { code: 'BACKUP_NOT_A_BACKUP', message: 'To nie jest plik kopii LockIn' },
    });
  });

  it('błędy walidacji wskazują tabelę, wiersz i pole', async () => {
    const services = createTestServices();
    const message = async (text: string) => {
      const result = await readBackup(services, text);
      return result.ok ? undefined : result.error.message;
    };
    const product = aProduct();

    expect(await message(backupJson({}, { tables: undefined }))).toBe('Plik kopii jest uszkodzony');
    expect(
      await message(backupJson({ products: [product, { ...product, id: 'p2', kcal: 'dużo' }] })),
    ).toBe('Plik kopii jest uszkodzony (products, wiersz 2, kcal)');
    expect(await message(backupJson({ settings: [{ key: 'theme', value: 'dark' }] }))).toBe(
      'Plik kopii jest uszkodzony (settings, wiersz 1, key)',
    );
    expect(
      await message(
        backupJson({
          recipes: [aRecipe({ id: 'r1' })],
          recipeIngredients: [anIngredient({ recipeId: 'r1', productId: 'brak' })],
        }),
      ),
    ).toBe(
      'Plik kopii jest uszkodzony (recipeIngredients, wiersz 1, productId: odwołanie do nieistniejącego rekordu)',
    );
  });

  it('kopia sprzed modułu siłowni (v1) → tabele treningowe są puste', async () => {
    const product = aProduct();
    const result = await readBackup(createTestServices(), backupJson({ products: [product] }));
    expect(result.ok && result.value.tables).toMatchObject({
      products: [product],
      exercises: [],
      workoutTemplates: [],
      workouts: [],
      workoutSets: [],
      activities: [],
    });
  });

  it('trening z nieznanym ćwiczeniem → uszkodzona kopia ze wskazaniem miejsca', async () => {
    const workout = aWorkout({ entries: [{ id: 'e', exerciseId: 'brak' }] });
    const result = await readBackup(
      createTestServices(),
      backupJson({ workouts: [workout] }, { schemaVersion: 2 }),
    );
    expect(result.ok || result.error.message).toContain('workouts, wiersz 1, entries.0.exerciseId');
  });

  it('kopia z nowszej wersji schematu → prośba o aktualizację aplikacji', async () => {
    const result = await readBackup(createTestServices(), backupJson({}, { schemaVersion: 99 }));
    expect(result.ok || result.error.code).toBe('BACKUP_TOO_NEW');
  });

  it('kopia ze starszej wersji: migracja do bieżącej przed walidacją', async () => {
    const services = createTestServices();
    const product = aProduct();
    const { name, ...oldShape } = product;
    const migrate = vi.fn((_: number, tables: Record<string, readonly unknown[]>) =>
      Promise.resolve({
        products: (tables.oldProducts ?? []).map((p) => ({ ...(p as object), name })),
      }),
    );
    const upgraded = { ...services, backup: { ...services.backup, schemaVersion: 2, migrate } };

    const result = await readBackup(upgraded, backupJson({ oldProducts: [oldShape] }));

    expect(migrate).toHaveBeenCalledWith(1, { oldProducts: [oldShape] });
    expect(result.ok && result.value.tables.products).toEqual([product]);
    expect(result.ok && result.value.schemaVersion).toBe(1);
  });

  it('migracja się nie udaje → plik uszkodzony', async () => {
    const services = createTestServices();
    const failing = {
      ...services,
      backup: { ...services.backup, schemaVersion: 2, migrate: () => Promise.reject(new Error()) },
    };
    const result = await readBackup(failing, backupJson({}));
    expect(result.ok || result.error.message).toBe(
      'Plik kopii jest uszkodzony (nie da się odtworzyć danych)',
    );
  });

  it('błąd zapisu (np. zdublowany slug) → bieżące dane nienaruszone', async () => {
    const services = createTestServices();
    await seed(services);
    const before = await services.backup.readAll();
    const backup = await readBackup(
      services,
      backupJson({ products: [aProduct({ slug: 'a' }), aProduct({ slug: 'a' })] }),
    );
    if (!backup.ok) throw new Error(backup.error.message);

    expect(await restoreBackup(services, backup.value)).toEqual({
      ok: false,
      error: {
        code: 'BACKUP_RESTORE_FAILED',
        message: 'Nie udało się przywrócić kopii — dane bez zmian',
      },
    });
    expect(await services.backup.readAll()).toEqual(before);
  });
});
