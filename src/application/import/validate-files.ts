import type { z } from 'zod';
import { kcalDeviation } from '../../domain/macros';
import type { CsvParser, CsvRecord, CsvTable } from '../ports';
import {
  INGREDIENT_COLUMNS,
  ingredientRowSchema,
  PRODUCT_COLUMNS,
  productRowSchema,
  RECIPE_COLUMNS,
  recipeRowSchema,
  type ColumnSpec,
} from './schemas';
import type {
  ImportBundle,
  ImportFileName,
  ImportFiles,
  ImportIssue,
  IngredientRow,
  ProductRow,
  RecipeRow,
} from './types';

export interface ValidationResult {
  readonly bundle: ImportBundle;
  readonly issues: readonly ImportIssue[];
}

const KCAL_TOLERANCE = 0.15;

type RawRow = Record<string, string | undefined>;
interface RawRecord {
  readonly line: number;
  readonly values: RawRow;
}

interface ParsedFile<T> {
  /** `null` = pliku nie da się przetworzyć (brak, pusty, brak wymaganej kolumny). */
  readonly rows: (T & { readonly line: number })[] | null;
  /** Slugi/klucze ze wszystkich wierszy, także błędnych — do walidacji referencji bez lawiny błędów. */
  readonly raw: RawRecord[];
}

/** Walidacja trzech plików wg docs/import-format.md §2–5 i §8. Nie dotyka bazy. */
export function validateImportFiles(files: ImportFiles, csv: CsvParser): ValidationResult {
  const issues: ImportIssue[] = [];
  const issue = (
    file: ImportFileName,
    level: ImportIssue['level'],
    message: string,
    line?: number,
    column?: string,
  ) => {
    issues.push({
      file,
      level,
      message,
      ...(line !== undefined && { line }),
      ...(column !== undefined && { column }),
    });
  };

  function parseFile<S extends z.ZodType<object, RawRow>>(
    file: ImportFileName,
    spec: readonly ColumnSpec[],
    schema: S,
  ): ParsedFile<z.output<S>> {
    const text = files[file];
    if (text === undefined) {
      issue(
        file,
        'critical',
        'brak pliku – wybierz products.csv, recipes.csv i recipe_ingredients.csv',
      );
      return { rows: null, raw: [] };
    }
    const table = csv.parse(text);
    for (const error of table.errors) issue(file, 'critical', error.message, error.line);
    if (table.header.length === 0) {
      issue(file, 'critical', 'plik jest pusty');
      return { rows: null, raw: [] };
    }

    const known = new Set(spec.map((c) => c.name));
    table.header.forEach((name) => {
      if (!known.has(name))
        issue(file, 'warning', `nieznana kolumna „${name}” zostanie pominięta`, 1);
    });
    const missing = spec.filter((c) => c.required && !table.header.includes(c.name));
    missing.forEach((c) => {
      issue(file, 'critical', `brak wymaganej kolumny „${c.name}”`, 1);
    });

    const raw = toRawRows(table, known);
    if (missing.length > 0) return { rows: null, raw };

    const rows: (z.output<S> & { line: number })[] = [];
    for (const row of raw) {
      const result = schema.safeParse(row.values);
      if (result.success) {
        rows.push({ ...result.data, line: row.line });
        continue;
      }
      const seen = new Set<string>();
      for (const zodIssue of result.error.issues) {
        const column = typeof zodIssue.path[0] === 'string' ? zodIssue.path[0] : undefined;
        const key = `${column ?? ''}|${zodIssue.message}`;
        if (seen.has(key)) continue;
        seen.add(key);
        issue(file, 'critical', zodIssue.message, row.line, column);
      }
    }
    return { rows, raw };
  }

  const productsFile = parseFile('products.csv', PRODUCT_COLUMNS, productRowSchema);
  const recipesFile = parseFile('recipes.csv', RECIPE_COLUMNS, recipeRowSchema);
  const ingredientsFile = parseFile(
    'recipe_ingredients.csv',
    INGREDIENT_COLUMNS,
    ingredientRowSchema,
  );

  const products = rejectDuplicates(productsFile.rows ?? [], 'products.csv', issue).map(
    (row): ProductRow => ({
      line: row.line,
      slug: row.slug,
      name: row.name,
      category: row.category,
      baseUnit: row.base_unit,
      ...(row.grams_per_piece !== undefined && { gramsPerPiece: row.grams_per_piece }),
      kcal: row.kcal_per_100,
      protein: row.protein_per_100,
      carbs: row.carbs_per_100,
      fat: row.fat_per_100,
      packageSize: row.package_size,
      ...(row.package_label !== undefined && { packageLabel: row.package_label }),
      isStaple: row.is_staple,
    }),
  );
  const recipes = rejectDuplicates(recipesFile.rows ?? [], 'recipes.csv', issue).map(
    (row): RecipeRow => ({
      line: row.line,
      slug: row.slug,
      name: row.name,
      category: row.category,
      taste: row.taste,
      prepMinutes: row.prep_minutes,
      ...(row.fridge_days !== undefined && { fridgeDays: row.fridge_days }),
      freezable: row.freezable,
      equipment: row.equipment,
      instructions: row.instructions ?? '',
    }),
  );

  for (const p of products) {
    if (p.packageLabel === undefined) {
      issue(
        'products.csv',
        'warning',
        'pusty opis opakowania na liście zakupów',
        p.line,
        'package_label',
      );
    }
    if (kcalDeviation(p) > KCAL_TOLERANCE) {
      const computed = Math.round(4 * p.protein + 4 * p.carbs + 9 * p.fat);
      issue(
        'products.csv',
        'warning',
        `kcal (${String(p.kcal)}) odbiega o ponad 15% od wyliczonych z makro (${String(computed)})`,
        p.line,
        'kcal_per_100',
      );
    }
  }

  // Referencje sprawdzamy względem slugów ze wszystkich wierszy, także błędnych z innych powodów.
  const productSlugs = new Set(productsFile.raw.map((r) => r.values.slug).filter(isString));
  const recipeSlugs = new Set(recipesFile.raw.map((r) => r.values.slug).filter(isString));
  const ingredients: IngredientRow[] = [];
  const pairs = new Map<string, number>();

  for (const row of ingredientsFile.rows ?? []) {
    let valid = true;
    if (recipesFile.rows !== null && !recipeSlugs.has(row.recipe_slug)) {
      issue(
        'recipe_ingredients.csv',
        'critical',
        `przepis "${row.recipe_slug}" nie istnieje w recipes.csv`,
        row.line,
      );
      valid = false;
    }
    if (productsFile.rows !== null && !productSlugs.has(row.product_slug)) {
      issue(
        'recipe_ingredients.csv',
        'critical',
        `produkt "${row.product_slug}" nie istnieje w products.csv`,
        row.line,
      );
      valid = false;
    }
    const pair = `${row.recipe_slug}|${row.product_slug}`;
    const firstLine = pairs.get(pair);
    if (firstLine !== undefined) {
      issue(
        'recipe_ingredients.csv',
        'critical',
        `produkt "${row.product_slug}" występuje już w przepisie "${row.recipe_slug}" (wiersz ${String(firstLine)})`,
        row.line,
      );
      valid = false;
    } else {
      pairs.set(pair, row.line);
    }
    if (valid) {
      ingredients.push({
        line: row.line,
        recipeSlug: row.recipe_slug,
        productSlug: row.product_slug,
        quantity: row.quantity,
      });
    }
  }

  if (ingredientsFile.rows !== null) {
    const usedRecipes = new Set(ingredientsFile.raw.map((r) => r.values.recipe_slug));
    const usedProducts = new Set(ingredientsFile.raw.map((r) => r.values.product_slug));
    for (const r of recipes) {
      if (!usedRecipes.has(r.slug)) {
        issue('recipes.csv', 'critical', `przepis "${r.slug}" nie ma żadnych składników`, r.line);
      }
    }
    for (const p of products) {
      if (!usedProducts.has(p.slug)) {
        issue(
          'products.csv',
          'warning',
          `produkt "${p.slug}" nie jest używany w żadnym przepisie`,
          p.line,
        );
      }
    }
  }

  return { bundle: { products, recipes, ingredients }, issues };
}

function toRawRows(table: CsvTable, known: ReadonlySet<string>): RawRecord[] {
  return table.records.map((record: CsvRecord) => {
    const values: RawRow = {};
    table.header.forEach((name, index) => {
      if (!known.has(name)) return;
      const value = record.cells[index]?.trim();
      values[name] = value === '' ? undefined : value;
    });
    return { line: record.line, values };
  });
}

function rejectDuplicates<T extends { slug: string; line: number }>(
  rows: readonly T[],
  file: ImportFileName,
  issue: (
    file: ImportFileName,
    level: 'critical',
    message: string,
    line: number,
    column: string,
  ) => void,
): T[] {
  const first = new Map<string, number>();
  return rows.filter((row) => {
    const line = first.get(row.slug);
    if (line === undefined) {
      first.set(row.slug, row.line);
      return true;
    }
    issue(
      file,
      'critical',
      `duplikat sluga "${row.slug}" (także wiersz ${String(line)})`,
      row.line,
      'slug',
    );
    return false;
  });
}

const isString = (value: string | undefined): value is string => value !== undefined;
