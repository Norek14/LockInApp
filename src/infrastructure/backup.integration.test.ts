import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { exportBackup } from '../application/backup/export-backup';
import { readBackup, restoreBackup } from '../application/backup/restore-backup';
import { adjustStock } from '../application/pantry/adjust-stock';
import { getOrCreateWeekPlan, setPlanItemPortions } from '../application/plan/week-plan';
import { togglePurchased } from '../application/shopping/toggle-check';
import { aProduct, aRecipe, anIngredient } from '../application/testing/fixtures';
import { createDexieRepositories } from './db/dexie-repositories';
import { LockInDb } from './db/lockin-db';
import { systemClock, uuidV7Generator } from './system';

let n = 0;
const opened: LockInDb[] = [];

function createServices() {
  const db = new LockInDb(`lockin-backup-${String(++n)}`);
  opened.push(db);
  let file = '';
  const services = {
    ...createDexieRepositories(db),
    ids: uuidV7Generator,
    clock: systemClock,
    files: {
      save: ({ content }: { content: string }) => {
        file = content;
        return Promise.resolve('saved' as const);
      },
    },
  };
  return { db, services, file: () => file };
}

afterEach(async () => {
  for (const db of opened.splice(0)) await db.delete();
});

describe('kopia zapasowa na Dexie', () => {
  it('eksport → wyczyszczenie bazy → przywrócenie daje identyczne dane', async () => {
    const { db, services, file } = createServices();
    await services.products.saveMany([aProduct({ id: 'kurczak' }), aProduct({ id: 'ryz' })]);
    await services.recipes.save(aRecipe({ id: 'butter' }));
    await services.recipes.replaceIngredients('butter', [
      anIngredient({ recipeId: 'butter', productId: 'kurczak', quantity: 200 }),
    ]);
    await adjustStock(services, { productId: 'kurczak', quantity: '1000' });
    const created = await getOrCreateWeekPlan(services, '2026-12-21');
    if (!created.ok) throw new Error(created.error.message);
    const plan = created.value;
    await setPlanItemPortions(services, { weekPlanId: plan.id, recipeId: 'butter', portions: 4 });
    await togglePurchased(services, {
      weekPlanId: plan.id,
      productId: 'ryz',
      checked: true,
      packages: 1,
    });
    await exportBackup(services);
    const before = await services.backup.readAll();

    await Promise.all(db.tables.map((table) => table.clear()));
    expect(await services.products.list()).toEqual([]);

    const backup = await readBackup(services, file());
    if (!backup.ok) throw new Error(backup.error.message);
    expect((await restoreBackup(services, backup.value)).ok).toBe(true);

    expect(await services.backup.readAll()).toEqual(before);
    expect(before.stockMovements.length).toBeGreaterThan(0);
    expect(before.shoppingChecks).toHaveLength(1);
  });

  it('kopię z jednej bazy przywracamy w innej (nowy telefon)', async () => {
    const source = createServices();
    await source.services.products.save(aProduct({ slug: 'jajko', name: 'Jajko' }));
    await exportBackup(source.services);

    const target = createServices();
    await target.services.products.save(aProduct({ slug: 'inne' }));
    const backup = await readBackup(target.services, source.file());
    if (!backup.ok) throw new Error(backup.error.message);
    await restoreBackup(target.services, backup.value);

    expect((await target.services.products.list()).map((p) => p.slug)).toEqual(['jajko']);
  });
});
