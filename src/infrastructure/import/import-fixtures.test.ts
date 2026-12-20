import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import expectedMacrosCsv from '../../../tests/fixtures/expected_macros.csv?raw';
import productsCsv from '../../../tests/fixtures/products.csv?raw';
import recipeIngredientsCsv from '../../../tests/fixtures/recipe_ingredients.csv?raw';
import recipesCsv from '../../../tests/fixtures/recipes.csv?raw';
import { applyImport } from '../../application/import/apply-import';
import { countChanges, NO_EXCLUSIONS } from '../../application/import/diff';
import { formatIssue, hasCritical } from '../../application/import/issues';
import { previewImport, type ImportPreview } from '../../application/import/preview-import';
import type { ImportFiles } from '../../application/import/types';
import { recipeMacros } from '../../domain/macros';
import { papaCsvParser } from '../csv/papa-csv-parser';
import { createDexieRepositories } from '../db/dexie-repositories';
import { LockInDb } from '../db/lockin-db';
import { systemClock, uuidV7Generator } from '../system';

const FIXTURES: ImportFiles = {
  'products.csv': productsCsv,
  'recipes.csv': recipesCsv,
  'recipe_ingredients.csv': recipeIngredientsCsv,
};

let n = 0;
let db: LockInDb;
let services: ReturnType<typeof createServices>;

function createServices(database: LockInDb) {
  return {
    ...createDexieRepositories(database),
    csv: papaCsvParser,
    ids: uuidV7Generator,
    clock: systemClock,
  };
}

function planOf(preview: ImportPreview) {
  if (!preview.plan) throw new Error(preview.issues.map(formatIssue).join('\n'));
  return preview.plan;
}

async function importFiles(files: ImportFiles) {
  const preview = await previewImport(services, files);
  const result = await applyImport(services, planOf(preview), NO_EXCLUSIONS);
  if (!result.ok) throw new Error(result.error.message);
  return preview;
}

beforeEach(() => {
  db = new LockInDb(`lockin-import-${String(++n)}`);
  services = createServices(db);
});

afterEach(async () => {
  await db.delete();
});

describe('import fixture’ów z arkusza (Dexie + Papa Parse)', () => {
  it('podgląd: brak błędów krytycznych, oczekiwane 4 ostrzeżenia, wszystko Nowe', async () => {
    const preview = await previewImport(services, FIXTURES);

    expect(hasCritical(preview.issues)).toBe(false);
    expect(preview.issues.map(formatIssue)).toEqual([
      'products.csv, wiersz 28: produkt "awokado" nie jest używany w żadnym przepisie',
      'products.csv, wiersz 67: produkt "sos-slodkie-chili" nie jest używany w żadnym przepisie',
      'products.csv, wiersz 68, kcal_per_100: kcal (10) odbiega o ponad 15% od wyliczonych z makro (4)',
      'products.csv, wiersz 68: produkt "sos-zero-kcal-np-kfd" nie jest używany w żadnym przepisie',
    ]);
    expect(countChanges(planOf(preview).products).new).toBe(68);
    expect(countChanges(planOf(preview).recipes).new).toBe(41);
  });

  it('pusta baza → po imporcie są wszystkie produkty, przepisy i składniki', async () => {
    await importFiles(FIXTURES);

    expect(await db.products.count()).toBe(68);
    expect(await db.recipes.count()).toBe(41);
    expect(await db.recipeIngredients.count()).toBe(214);
  });

  it('makro każdego przepisu zgadza się z expected_macros.csv (±1)', async () => {
    await importFiles(FIXTURES);
    const expected = papaCsvParser.parse(expectedMacrosCsv);
    const col = (name: string) => expected.header.indexOf(name);
    const products = new Map((await services.products.list()).map((p) => [p.id, p]));

    expect(expected.records).toHaveLength(41);
    for (const { cells } of expected.records) {
      const slug = cells[col('recipe_slug')] ?? '';
      const recipe = await services.recipes.getBySlug(slug);
      expect(recipe, slug).toBeDefined();
      const ingredients = await services.recipes.getIngredients(recipe?.id ?? '');
      const macros = recipeMacros(
        ingredients.map((i) => {
          const product = products.get(i.productId);
          if (!product) throw new Error(`Brak produktu ${i.productId}`);
          return { product, quantity: i.quantity };
        }),
      );
      const close = (actual: number, column: string) => {
        expect(
          Math.abs(actual - Number(cells[col(column)])),
          `${slug} ${column}`,
        ).toBeLessThanOrEqual(1);
      };
      close(macros.kcal, 'kcal');
      close(macros.protein, 'protein_g');
      close(macros.carbs, 'carbs_g');
      close(macros.fat, 'fat_g');
    }
  });

  it('inne kcal „piers-z-kurczaka” → Zmienione z przed/po, po zapisie to samo id', async () => {
    await importFiles(FIXTURES);
    const before = await services.products.getBySlug('piers-z-kurczaka');
    const changedCsv = productsCsv.replace(
      /^(piers-z-kurczaka,[^,]*,[^,]*,[^,]*,[^,]*,)(\d+(?:\.\d+)?)/m,
      (_match, prefix: string) => `${prefix}123`,
    );
    expect(changedCsv).not.toBe(productsCsv);

    const preview = await previewImport(services, { ...FIXTURES, 'products.csv': changedCsv });
    const plan = planOf(preview);
    const change = plan.products.find((p) => p.slug === 'piers-z-kurczaka');
    expect(change?.kind).toBe('changed');
    expect(change?.changes).toEqual([
      { label: 'kcal / 100', before: String(before?.kcal), after: '123' },
    ]);
    expect(countChanges(plan.products)).toMatchObject({ changed: 1, unchanged: 67 });

    await applyImport(services, plan, NO_EXCLUSIONS);
    const after = await services.products.getBySlug('piers-z-kurczaka');
    expect(after?.id).toBe(before?.id);
    expect(after?.kcal).toBe(123);
  });

  it('import dwa razy z rzędu nie tworzy duplikatów i niczego nie zmienia', async () => {
    await importFiles(FIXTURES);
    const snapshot = async () => ({
      products: await db.products.toArray(),
      recipes: await db.recipes.toArray(),
      ingredients: await db.recipeIngredients.toArray(),
    });
    const first = await snapshot();

    const preview = await importFiles(FIXTURES);

    expect(countChanges(planOf(preview).products)).toEqual({
      new: 0,
      changed: 0,
      unchanged: 68,
      archive: 0,
      restore: 0,
    });
    expect(countChanges(planOf(preview).recipes)).toEqual({
      new: 0,
      changed: 0,
      unchanged: 41,
      archive: 0,
      restore: 0,
    });
    expect(await snapshot()).toEqual(first);
  });

  it('import nie dotyka spiżarni, ruchów, planów i ustawień', async () => {
    await services.settings.set('importVersion', 'x');
    await importFiles(FIXTURES);
    expect(await db.pantryStock.count()).toBe(0);
    expect(await db.stockMovements.count()).toBe(0);
    expect(await db.weekPlans.count()).toBe(0);
    expect(await services.settings.get('importVersion')).toBe('x');
  });
});
