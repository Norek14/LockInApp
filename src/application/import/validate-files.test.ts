import { describe, expect, it } from 'vitest';
import { csv, simpleCsvParser } from '../testing/simple-csv';
import { formatIssue, hasCritical } from './issues';
import {
  ingredientRow,
  importFiles,
  PRODUCT_HEADER,
  productRow,
  recipeRow,
  rice,
} from './test-data';
import type { ImportFiles } from './types';
import { validateImportFiles } from './validate-files';

const validate = (files: ImportFiles) => validateImportFiles(files, simpleCsvParser);
const critical = (files: ImportFiles) =>
  validate(files).issues.filter((i) => i.level === 'critical');
const warnings = (files: ImportFiles) =>
  validate(files).issues.filter((i) => i.level === 'warning');

describe('validateImportFiles – poprawne pliki', () => {
  it('nie zgłasza błędów i mapuje wiersze na model domeny', () => {
    const { bundle, issues } = validate(importFiles());

    expect(issues).toEqual([]);
    expect(bundle.products[0]).toEqual({
      line: 2,
      slug: 'piers-z-kurczaka',
      name: 'Pierś z kurczaka',
      category: 'meat_fish',
      baseUnit: 'g',
      kcal: 98,
      protein: 21.5,
      carbs: 0,
      fat: 1.3,
      packageSize: 500,
      packageLabel: 'tacka 500 g',
      isStaple: false,
    });
    expect(bundle.recipes[0]).toMatchObject({
      slug: 'kurczak-z-ryzem',
      prepMinutes: 30,
      fridgeDays: 3,
      freezable: true,
      equipment: ['Patelnia', 'Garnek'],
    });
    expect(bundle.ingredients).toHaveLength(2);
  });

  it('przyjmuje produkt w sztukach z wagą sztuki (Tortilla 62 g/szt.)', () => {
    const tortilla = productRow({
      slug: 'tortilla',
      name: 'Tortilla',
      category: 'bakery',
      base_unit: 'szt',
      grams_per_piece: 62,
      kcal_per_100: 300,
      protein_per_100: 8,
      carbs_per_100: 50,
      fat_per_100: 7,
      package_size: 6,
    });
    const { bundle, issues } = validate(
      importFiles({
        products: [productRow(), tortilla],
        ingredients: [ingredientRow(), ingredientRow({ product_slug: 'tortilla', quantity: 2 })],
      }),
    );
    expect(hasCritical(issues)).toBe(false);
    expect(bundle.products[1]).toMatchObject({ baseUnit: 'szt', gramsPerPiece: 62 });
  });

  it('opcjonalne pola puste → brak wartości', () => {
    const { bundle } = validate(
      importFiles({ recipes: [recipeRow({ fridge_days: '', equipment: '', instructions: '' })] }),
    );
    expect(bundle.recipes[0]).not.toHaveProperty('fridgeDays');
    expect(bundle.recipes[0]).toMatchObject({ equipment: [], instructions: '' });
  });
});

describe('validateImportFiles – błędy krytyczne (US-1.3)', () => {
  it('kcal < 0: wiersz, kolumna i komunikat „kcal musi być ≥ 0”', () => {
    const issues = critical(importFiles({ products: [productRow({ kcal_per_100: -5 }), rice] }));
    expect(issues).toEqual([
      {
        file: 'products.csv',
        line: 2,
        column: 'kcal_per_100',
        level: 'critical',
        message: 'kcal musi być ≥ 0',
      },
    ]);
    expect(issues.map(formatIssue)[0]).toBe(
      'products.csv, wiersz 2, kcal_per_100: kcal musi być ≥ 0',
    );
  });

  it('składnik wskazuje nieistniejący produkt: plik, wiersz, powód', () => {
    const issues = critical(
      importFiles({
        ingredients: [
          ingredientRow(),
          ingredientRow({ product_slug: 'ryz-basmati' }),
          ingredientRow({ product_slug: 'piers-kurczaka' }),
        ],
      }),
    );
    expect(issues.map(formatIssue)).toEqual([
      'recipe_ingredients.csv, wiersz 4: produkt "piers-kurczaka" nie istnieje w products.csv',
    ]);
  });

  it('składnik wskazuje nieistniejący przepis', () => {
    const issues = critical(
      importFiles({
        ingredients: [ingredientRow(), ingredientRow({ recipe_slug: 'nie-ma', quantity: 10 })],
      }),
    );
    expect(issues.map((i) => i.message)).toEqual(['przepis "nie-ma" nie istnieje w recipes.csv']);
  });

  it('brak pliku i plik pusty', () => {
    const files = importFiles();
    delete files['recipes.csv'];
    files['recipe_ingredients.csv'] = '';
    expect(critical(files).map(formatIssue)).toEqual([
      'recipes.csv: brak pliku – wybierz products.csv, recipes.csv i recipe_ingredients.csv',
      'recipe_ingredients.csv: plik jest pusty',
    ]);
  });

  it('brak wymaganej kolumny; nieznana kolumna to ostrzeżenie', () => {
    const header = [...PRODUCT_HEADER.filter((h) => h !== 'kcal_per_100'), 'uwagi'];
    const files = { ...importFiles(), 'products.csv': csv(header, [productRow(), rice]) };

    expect(critical(files).map(formatIssue)).toEqual([
      'products.csv, wiersz 1: brak wymaganej kolumny „kcal_per_100”',
    ]);
    expect(warnings(files).map(formatIssue)).toEqual([
      'products.csv, wiersz 1: nieznana kolumna „uwagi” zostanie pominięta',
    ]);
  });

  it('kolejność kolumn jest dowolna', () => {
    const header = [...PRODUCT_HEADER].reverse();
    const files = { ...importFiles(), 'products.csv': csv(header, [productRow(), rice]) };
    expect(validate(files).issues).toEqual([]);
  });

  it('duplikat sluga wskazuje oba wiersze', () => {
    const issues = critical(importFiles({ recipes: [recipeRow(), recipeRow({ name: 'Inny' })] }));
    expect(issues.map(formatIssue)).toEqual([
      'recipes.csv, wiersz 3, slug: duplikat sluga "kurczak-z-ryzem" (także wiersz 2)',
    ]);
  });

  it('ten sam produkt dwa razy w przepisie', () => {
    const issues = critical(
      importFiles({
        ingredients: [
          ingredientRow(),
          ingredientRow({ quantity: 50 }),
          ingredientRow({ product_slug: 'ryz-basmati' }),
        ],
      }),
    );
    expect(issues.map((i) => i.message)).toEqual([
      'produkt "piers-z-kurczaka" występuje już w przepisie "kurczak-z-ryzem" (wiersz 2)',
    ]);
  });

  it('przepis bez składników', () => {
    const issues = critical(
      importFiles({ recipes: [recipeRow(), recipeRow({ slug: 'pusty', name: 'Pusty' })] }),
    );
    expect(issues.map(formatIssue)).toEqual([
      'recipes.csv, wiersz 3: przepis "pusty" nie ma żadnych składników',
    ]);
  });

  it.each([
    [{ slug: 'Piers Kurczaka' }, 'slug', 'niepoprawny slug „Piers Kurczaka”'],
    [{ name: '' }, 'name', 'wymagana wartość'],
    [{ category: 'meat' }, 'category', 'nieznana wartość „meat” (dozwolone: meat_fish, dairy_eggs'],
    [{ base_unit: 'kg' }, 'base_unit', 'nieznana wartość „kg”'],
    [{ kcal_per_100: '12;5' }, 'kcal_per_100', 'kcal musi być liczbą z kropką dziesiętną'],
    [{ protein_per_100: 'dużo' }, 'protein_per_100', 'białko musi być liczbą'],
    [{ package_size: 0 }, 'package_size', 'wielkość opakowania musi być > 0'],
    [{ package_size: 12.5 }, 'package_size', 'wielkość opakowania musi być liczbą całkowitą'],
    [{ is_staple: 'tak' }, 'is_staple', 'is_staple: dozwolone wartości true lub false'],
    [{ base_unit: 'szt' }, 'grams_per_piece', 'waga sztuki jest wymagana dla jednostki szt'],
    [{ grams_per_piece: 50 }, 'grams_per_piece', 'waga sztuki musi być pusta dla jednostki g'],
    [{ name: 'x'.repeat(121) }, 'name', 'nazwa: maks. 120 znaków'],
  ])('produkt %j → %s: %s', (overrides, column, message) => {
    const [issue] = critical(importFiles({ products: [productRow(overrides), rice] }));
    expect(issue).toMatchObject({ file: 'products.csv', line: 2, column });
    expect(issue?.message).toContain(message);
  });

  it('suma makro > 100 g na 100 g', () => {
    const [issue] = critical(
      importFiles({
        products: [
          productRow({
            protein_per_100: 60,
            carbs_per_100: 30,
            fat_per_100: 15,
            kcal_per_100: 495,
          }),
          rice,
        ],
      }),
    );
    expect(issue).toMatchObject({
      line: 2,
      message: 'suma białka, węglowodanów i tłuszczu przekracza 100 g na 100 g',
    });
    expect(issue).not.toHaveProperty('column');
  });

  it.each([
    [{ category: 'brunch' }, 'category', 'nieznana wartość „brunch”'],
    [{ taste: 'umami' }, 'taste', 'nieznana wartość „umami” (dozwolone: sweet, savory)'],
    [{ prep_minutes: -1 }, 'prep_minutes', 'czas przygotowania musi być ≥ 0'],
    [{ fridge_days: 0 }, 'fridge_days', 'dni w lodówce musi być ≥ 1'],
    [{ freezable: '' }, 'freezable', 'wymagana wartość'],
    [{ instructions: 'x'.repeat(4001) }, 'instructions', 'instrukcje: maks. 4000 znaków'],
  ])('przepis %j → %s: %s', (overrides, column, message) => {
    const [issue] = critical(importFiles({ recipes: [recipeRow(overrides)] }));
    expect(issue).toMatchObject({ file: 'recipes.csv', line: 2, column });
    expect(issue?.message).toContain(message);
  });

  it('ilość składnika musi być liczbą całkowitą > 0', () => {
    const issues = critical(
      importFiles({
        ingredients: [
          ingredientRow({ quantity: 0 }),
          ingredientRow({ product_slug: 'ryz-basmati', quantity: 7.5 }),
        ],
      }),
    );
    expect(issues.map(formatIssue)).toEqual([
      'recipe_ingredients.csv, wiersz 2, quantity: ilość musi być > 0',
      'recipe_ingredients.csv, wiersz 3, quantity: ilość musi być liczbą całkowitą',
    ]);
  });

  it('błędny wiersz produktu nie powoduje dodatkowych błędów „nie istnieje” w składnikach', () => {
    const issues = critical(importFiles({ products: [productRow({ kcal_per_100: -1 }), rice] }));
    expect(issues).toHaveLength(1);
  });
});

describe('validateImportFiles – ostrzeżenia', () => {
  it('niespójne kcal, pusty opis opakowania i nieużywany produkt nie blokują importu', () => {
    const files = importFiles({
      products: [
        productRow({ kcal_per_100: 150 }),
        rice,
        productRow({
          slug: 'awokado',
          name: 'Awokado',
          category: 'produce',
          package_label: '',
          kcal_per_100: 160,
          protein_per_100: 2,
          carbs_per_100: 2,
          fat_per_100: 15,
        }),
      ],
    });
    const { issues } = validate(files);

    expect(hasCritical(issues)).toBe(false);
    expect(issues.map(formatIssue)).toEqual([
      'products.csv, wiersz 2, kcal_per_100: kcal (150) odbiega o ponad 15% od wyliczonych z makro (98)',
      'products.csv, wiersz 4, package_label: pusty opis opakowania na liście zakupów',
      'products.csv, wiersz 4: produkt "awokado" nie jest używany w żadnym przepisie',
    ]);
  });
});
