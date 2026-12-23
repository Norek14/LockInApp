import { describe, expect, it, vi } from 'vitest';
import type { FileSaver, FileToSave } from '../ports';
import { aMovement, aProduct, aStock } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { BACKUP_FORMAT, backupFileName } from './backup-file';
import { exportBackup } from './export-backup';

function savingTo(outcome: 'saved' | 'cancelled') {
  const saved: FileToSave[] = [];
  const files: FileSaver = {
    save: (file) => {
      saved.push(file);
      return Promise.resolve(outcome);
    },
  };
  return { files, saved };
}

describe('backupFileName', () => {
  it('kuchnia-backup-RRRR-MM-DD.json w strefie Europe/Warsaw', () => {
    expect(backupFileName(Date.UTC(2026, 11, 21, 10))).toBe('kuchnia-backup-2026-12-21.json');
    // 23:30 UTC 31 grudnia to już 1 stycznia w Polsce.
    expect(backupFileName(Date.UTC(2026, 11, 31, 23, 30))).toBe('kuchnia-backup-2027-01-01.json');
  });
});

describe('exportBackup', () => {
  it('zapisuje plik ze wszystkimi tabelami i wersją schematu, zapamiętuje datę kopii', async () => {
    const { files, saved } = savingTo('saved');
    const services = createTestServices({ files });
    const product = aProduct({ slug: 'ryz' });
    await services.products.save(product);
    await services.pantryStock.save(aStock({ productId: product.id, quantity: 500 }));
    await services.stockMovements.append([aMovement({ productId: product.id, delta: 500 })]);
    await services.settings.set('mealsPerDay', 4);

    const result = await exportBackup(services);

    const now = services.clock.now();
    expect(result).toEqual({
      ok: true,
      value: { fileName: backupFileName(now), outcome: 'saved' },
    });
    expect(saved).toHaveLength(1);
    const [file] = saved;
    expect(file?.name).toBe(backupFileName(now));
    expect(file?.mimeType).toBe('application/json');
    const content: unknown = JSON.parse(file?.content ?? '');
    expect(content).toEqual({
      format: BACKUP_FORMAT,
      schemaVersion: services.backup.schemaVersion,
      exportedAt: now,
      tables: {
        products: [product],
        recipes: [],
        recipeIngredients: [],
        pantryStock: [aStock({ productId: product.id, quantity: 500 })],
        stockMovements: [expect.objectContaining({ productId: product.id, delta: 500 })],
        weekPlans: [],
        weekPlanItems: [],
        shoppingChecks: [],
        settings: [{ key: 'mealsPerDay', value: 4 }],
        exercises: [],
        workoutTemplates: [],
        workouts: [],
        workoutSets: [],
        activities: [],
      },
    });
    expect(await services.settings.get('lastBackupAt')).toBe(now);
  });

  it('zamknięcie arkusza bez zapisu nie zmienia daty ostatniej kopii', async () => {
    const { files } = savingTo('cancelled');
    const services = createTestServices({ files });
    await services.settings.set('lastBackupAt', 123);

    const result = await exportBackup(services);

    expect(result.ok && result.value.outcome).toBe('cancelled');
    expect(await services.settings.get('lastBackupAt')).toBe(123);
  });

  it('błąd zapisu pliku → błąd domenowy, data kopii bez zmian', async () => {
    const services = createTestServices({
      files: { save: vi.fn().mockRejectedValue(new Error('brak miejsca')) },
    });

    const result = await exportBackup(services);

    expect(result).toEqual({
      ok: false,
      error: { code: 'BACKUP_SAVE_FAILED', message: 'Nie udało się zapisać pliku kopii' },
    });
    expect(await services.settings.get('lastBackupAt')).toBeUndefined();
  });
});
