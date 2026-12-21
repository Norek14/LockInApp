import { describe, expect, it } from 'vitest';
import type { AppServices } from '../services';
import { eatRecipe } from '../cooking/eat-recipe';
import { createTestServices } from '../testing/test-services';
import { applyImport } from './apply-import';
import { archiveBlockers, countChanges, NO_EXCLUSIONS, type ArchiveExclusions } from './diff';
import { importIssues, previewImport, type ImportPreview } from './preview-import';
import { hasCritical } from './issues';
import { ingredientRow, importFiles, productRow, recipeRow, rice } from './test-data';
import type { ImportFiles } from './types';

function services(): AppServices {
  let now = 1_000;
  return createTestServices({ clock: { now: () => (now += 1_000) } });
}

async function runImport(
  s: AppServices,
  files: ImportFiles,
  exclusions: ArchiveExclusions = NO_EXCLUSIONS,
) {
  const preview = await previewImport(s, files);
  const result = await applyImport(s, planOf(preview), exclusions);
  if (!result.ok) throw new Error(result.error.message);
  return { preview, summary: result.value };
}

function planOf(preview: ImportPreview) {
  if (!preview.plan) throw new Error(`Podgląd z błędami: ${JSON.stringify(preview.issues)}`);
  return preview.plan;
}

const kinds = (changes: readonly { slug: string; kind: string }[]) =>
  Object.fromEntries(changes.map((c) => [c.slug, c.kind]));

describe('import – pusta baza', () => {
  it('podgląd pokazuje wszystko jako Nowe i niczego nie zapisuje (Anuluj = baza bez zmian)', async () => {
    const s = services();
    const preview = await previewImport(s, importFiles());

    expect(preview.issues).toEqual([]);
    expect(countChanges(preview.plan?.products ?? [])).toMatchObject({ new: 2 });
    expect(countChanges(preview.plan?.recipes ?? [])).toMatchObject({ new: 1 });
    expect(await s.products.list({ includeArchived: true })).toEqual([]);
    expect(await s.recipes.list({ includeArchived: true })).toEqual([]);
  });

  it('po potwierdzeniu powstają produkty, przepisy i składniki z poprawnymi id', async () => {
    const s = services();
    const { summary } = await runImport(s, importFiles());

    expect(summary.products.new).toBe(2);
    expect(summary.recipes.new).toBe(1);
    const products = await s.products.list();
    const recipe = await s.recipes.getBySlug('kurczak-z-ryzem');
    expect(recipe).toMatchObject({
      name: 'Kurczak z ryżem',
      equipment: ['Patelnia', 'Garnek'],
      updatedAt: 2_000,
    });
    expect(recipe).not.toHaveProperty('line');
    const ingredients = await s.recipes.getIngredients(recipe?.id ?? '');
    const idBySlug = new Map(products.map((p) => [p.slug, p.id]));
    expect(ingredients.map((i) => [i.productId, i.quantity]).sort()).toEqual(
      [
        [idBySlug.get('piers-z-kurczaka'), 150],
        [idBySlug.get('ryz-basmati'), 70],
      ].sort(),
    );
  });

  it('błędy krytyczne: brak planu, brak zapisu', async () => {
    const s = services();
    const preview = await previewImport(
      s,
      importFiles({ products: [productRow({ kcal_per_100: -1 }), rice] }),
    );
    expect(preview.plan).toBeNull();
    expect(preview.issues[0]?.message).toBe('kcal musi być ≥ 0');
  });
});

describe('import – baza z danymi', () => {
  it('zmienione kcal: grupa Zmienione z wartością przed i po; po zapisie to samo id', async () => {
    const s = services();
    await runImport(s, importFiles({ products: [productRow({ kcal_per_100: 90 }), rice] }));
    const before = await s.products.getBySlug('piers-z-kurczaka');

    const preview = await previewImport(s, importFiles());
    const change = preview.plan?.products.find((p) => p.slug === 'piers-z-kurczaka');
    expect(change?.kind).toBe('changed');
    expect(change?.changes).toEqual([{ label: 'kcal / 100', before: '90', after: '98' }]);
    expect(kinds(preview.plan?.products ?? [])).toMatchObject({ 'ryz-basmati': 'unchanged' });

    await applyImport(s, planOf(preview), NO_EXCLUSIONS);
    const after = await s.products.getBySlug('piers-z-kurczaka');
    expect(after?.id).toBe(before?.id);
    expect(after?.kcal).toBe(98);
  });

  it('ponowny import tych samych plików: wszystko Bez zmian, zero zapisów', async () => {
    const s = services();
    await runImport(s, importFiles());
    const recipeBefore = await s.recipes.getBySlug('kurczak-z-ryzem');
    const ingredientsBefore = await s.recipes.getIngredients(recipeBefore?.id ?? '');

    const { preview, summary } = await runImport(s, importFiles());

    expect(countChanges(preview.plan?.products ?? [])).toEqual({
      new: 0,
      changed: 0,
      unchanged: 2,
      archive: 0,
      restore: 0,
    });
    expect(summary.recipes.unchanged).toBe(1);
    expect(await s.products.list()).toHaveLength(2);
    expect(await s.recipes.getBySlug('kurczak-z-ryzem')).toEqual(recipeBefore);
    expect(await s.recipes.getIngredients(recipeBefore?.id ?? '')).toEqual(ingredientsBefore);
  });

  it('zmiana składu to przepis Zmieniony; zapis zastępuje cały skład', async () => {
    const s = services();
    await runImport(s, importFiles());

    const files = importFiles({
      ingredients: [
        ingredientRow({ quantity: 200 }),
        ingredientRow({ product_slug: 'ryz-basmati', quantity: 70 }),
      ],
    });
    const preview = await previewImport(s, files);
    const change = preview.plan?.recipes[0];
    expect(change?.kind).toBe('changed');
    expect(change?.changes).toEqual([
      { label: 'składnik piers-z-kurczaka', before: '150', after: '200' },
    ]);

    await applyImport(s, planOf(preview), NO_EXCLUSIONS);
    const recipe = await s.recipes.getBySlug('kurczak-z-ryzem');
    const quantities = (await s.recipes.getIngredients(recipe?.id ?? ''))
      .map((i) => i.quantity)
      .sort();
    expect(quantities).toEqual([200, 70].sort());
  });

  it('zmiana pól przepisu pokazuje diff pól', async () => {
    const s = services();
    await runImport(s, importFiles());
    const preview = await previewImport(
      s,
      importFiles({ recipes: [recipeRow({ prep_minutes: 25, equipment: 'Garnek' })] }),
    );
    expect(preview.plan?.recipes[0]?.changes).toEqual([
      { label: 'czas (min)', before: '30', after: '25' },
      { label: 'sprzęt', before: 'Patelnia, Garnek', after: 'Garnek' },
    ]);
  });
});

describe('import – archiwizacja i przywracanie (§7)', () => {
  const twoRecipes = () =>
    importFiles({
      recipes: [
        recipeRow(),
        recipeRow({ slug: 'ryz-na-slodko', name: 'Ryż na słodko', taste: 'sweet' }),
      ],
      ingredients: [
        ingredientRow(),
        ingredientRow({ product_slug: 'ryz-basmati', quantity: 70 }),
        ingredientRow({ recipe_slug: 'ryz-na-slodko', product_slug: 'ryz-basmati', quantity: 80 }),
      ],
    });

  it('rekord nieobecny w pliku trafia do Do archiwizacji i dostaje archivedAt', async () => {
    const s = services();
    await runImport(s, twoRecipes());

    const files = importFiles({ products: [productRow(), rice] });
    const preview = await previewImport(s, files);
    expect(kinds(preview.plan?.recipes ?? [])).toEqual({
      'kurczak-z-ryzem': 'unchanged',
      'ryz-na-slodko': 'archive',
    });

    const result = await applyImport(s, planOf(preview), NO_EXCLUSIONS);
    expect(result.ok && result.value.recipes.archive).toBe(1);
    expect((await s.recipes.list()).map((r) => r.slug)).toEqual(['kurczak-z-ryzem']);
    const archived = await s.recipes.getBySlug('ryz-na-slodko');
    expect(archived?.archivedAt).toBeGreaterThan(0);
  });

  it('US-1.4: ruchy z gotowania zarchiwizowanego przepisu dalej wskazują jego nazwę i skład', async () => {
    const s = services();
    await runImport(s, twoRecipes());
    const sweet = await s.recipes.getBySlug('ryz-na-slodko');
    if (!sweet) throw new Error('brak przepisu');
    const eaten = await eatRecipe(s, { recipeId: sweet.id, portions: 1 });
    if (!eaten.ok) throw new Error(eaten.error.message);

    await runImport(s, importFiles());

    expect((await s.recipes.list()).map((r) => r.slug)).not.toContain('ryz-na-slodko');
    const [ingredient] = await s.recipes.getIngredients(sweet.id);
    const history = await s.stockMovements.listByProduct(ingredient?.productId ?? '');
    const movement = history.find((m) => m.reason === 'EAT');
    expect(movement?.refId).toBe(sweet.id);
    expect(eaten.value).toContainEqual(movement);
    const fromHistory = await s.recipes.getById(movement?.refId ?? '');
    expect(fromHistory?.name).toBe('Ryż na słodko');
    expect(fromHistory?.archivedAt).toBeGreaterThan(0);
    expect(await s.recipes.getIngredients(sweet.id)).toHaveLength(1);
  });

  it('odznaczona pozycja archiwizacji zostaje aktywna', async () => {
    const s = services();
    await runImport(s, twoRecipes());
    const preview = await previewImport(s, importFiles());
    await applyImport(s, planOf(preview), {
      products: new Set(),
      recipes: new Set(['ryz-na-slodko']),
    });

    expect(await s.recipes.list()).toHaveLength(2);
  });

  it('zarchiwizowany rekord obecny w pliku jest przywracany (z aktualizacją)', async () => {
    const s = services();
    await runImport(s, twoRecipes());
    await runImport(s, importFiles());

    const preview = await previewImport(s, twoRecipes());
    expect(kinds(preview.plan?.recipes ?? [])).toMatchObject({ 'ryz-na-slodko': 'restore' });
    await applyImport(s, planOf(preview), NO_EXCLUSIONS);

    const restored = await s.recipes.getBySlug('ryz-na-slodko');
    expect(restored).not.toHaveProperty('archivedAt');
    expect(await s.recipes.list()).toHaveLength(2);
  });

  it('archiwizacja produktu używanego przez aktywny przepis jest zablokowana', async () => {
    const s = services();
    const oats = productRow({
      slug: 'platki-owsiane',
      name: 'Płatki owsiane',
      category: 'dry_canned',
      kcal_per_100: 370,
      protein_per_100: 13,
      carbs_per_100: 60,
      fat_per_100: 7,
    });
    await runImport(
      s,
      importFiles({
        products: [productRow(), rice, oats],
        recipes: [recipeRow(), recipeRow({ slug: 'owsianka', name: 'Owsianka', taste: 'sweet' })],
        ingredients: [
          ingredientRow(),
          ingredientRow({ product_slug: 'ryz-basmati' }),
          ingredientRow({ recipe_slug: 'owsianka', product_slug: 'platki-owsiane', quantity: 60 }),
        ],
      }),
    );

    // W nowym pliku nie ma owsianki ani płatków; użytkownik odznacza archiwizację owsianki.
    const preview = await previewImport(s, importFiles());
    const keepOatmeal = { products: new Set<string>(), recipes: new Set(['owsianka']) };
    expect(archiveBlockers(planOf(preview), NO_EXCLUSIONS)).toEqual([]);
    expect(archiveBlockers(planOf(preview), keepOatmeal).map((i) => i.message)).toEqual([
      'produkt "platki-owsiane" nie może zostać zarchiwizowany – używa go aktywny przepis "owsianka"',
    ]);

    expect(hasCritical(importIssues(preview, NO_EXCLUSIONS))).toBe(false);
    expect(hasCritical(importIssues(preview, keepOatmeal))).toBe(true);

    const result = await applyImport(s, planOf(preview), keepOatmeal);
    expect(result).toMatchObject({ ok: false, error: { code: 'IMPORT_ARCHIVE_BLOCKED' } });
    expect(await s.products.list()).toHaveLength(3);
  });
});
