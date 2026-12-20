import type { Id, Product, Recipe, RecipeIngredient } from '../../domain/model';
import type { ImportBundle, ImportIssue, IngredientRow, ProductRow, RecipeRow } from './types';

export type ChangeKind = 'new' | 'changed' | 'unchanged' | 'archive' | 'restore';
export const CHANGE_KINDS: readonly ChangeKind[] = [
  'new',
  'changed',
  'restore',
  'archive',
  'unchanged',
];

export interface FieldChange {
  readonly label: string;
  readonly before: string;
  readonly after: string;
}

export interface ProductChange {
  readonly kind: ChangeKind;
  readonly slug: string;
  readonly name: string;
  readonly existing?: Product;
  readonly next?: ProductRow;
  readonly changes: readonly FieldChange[];
}

export interface RecipeChange {
  readonly kind: ChangeKind;
  readonly slug: string;
  readonly name: string;
  readonly existing?: Recipe;
  readonly next?: RecipeRow;
  readonly nextIngredients: readonly IngredientRow[];
  /** Slugi produktów obecnego składu w bazie (do blokady archiwizacji). */
  readonly existingIngredientSlugs: readonly string[];
  readonly changes: readonly FieldChange[];
}

export interface ImportPlan {
  readonly products: readonly ProductChange[];
  readonly recipes: readonly RecipeChange[];
}

export interface ExistingState {
  /** Wszystkie rekordy, także zarchiwizowane. */
  readonly products: readonly Product[];
  readonly recipes: readonly Recipe[];
  readonly ingredientsByRecipe: ReadonlyMap<Id, readonly RecipeIngredient[]>;
}

/** Slugi pozycji „Do archiwizacji” odznaczonych przez użytkownika. */
export interface ArchiveExclusions {
  readonly products: ReadonlySet<string>;
  readonly recipes: ReadonlySet<string>;
}

export const NO_EXCLUSIONS: ArchiveExclusions = { products: new Set(), recipes: new Set() };

type Value = string | number | boolean | readonly string[] | undefined;

const format = (value: Value): string => {
  if (value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'tak' : 'nie';
  if (typeof value === 'object') return value.length === 0 ? '—' : value.join(', ');
  return String(value);
};

type ProductFields = Omit<Product, 'id' | 'archivedAt' | 'slug'>;
type RecipeFields = Omit<Recipe, 'id' | 'archivedAt' | 'updatedAt' | 'slug'>;

const PRODUCT_FIELDS: readonly [string, (p: ProductFields) => Value][] = [
  ['nazwa', (p) => p.name],
  ['kategoria', (p) => p.category],
  ['jednostka', (p) => p.baseUnit],
  ['waga sztuki (g)', (p) => p.gramsPerPiece],
  ['kcal / 100', (p) => p.kcal],
  ['białko / 100', (p) => p.protein],
  ['węglowodany / 100', (p) => p.carbs],
  ['tłuszcz / 100', (p) => p.fat],
  ['opakowanie', (p) => p.packageSize],
  ['opis opakowania', (p) => p.packageLabel],
  ['zawsze w domu', (p) => p.isStaple],
];

const RECIPE_FIELDS: readonly [string, (r: RecipeFields) => Value][] = [
  ['nazwa', (r) => r.name],
  ['kategoria', (r) => r.category],
  ['smak', (r) => r.taste],
  ['czas (min)', (r) => r.prepMinutes],
  ['dni w lodówce', (r) => r.fridgeDays],
  ['do mrożenia', (r) => r.freezable],
  ['sprzęt', (r) => r.equipment],
  ['instrukcje', (r) => r.instructions],
];

function fieldChanges<T>(
  fields: readonly [string, (entity: T) => Value][],
  before: T,
  after: T,
): FieldChange[] {
  return fields.flatMap(([label, get]) => {
    const [b, a] = [format(get(before)), format(get(after))];
    return b === a ? [] : [{ label, before: b, after: a }];
  });
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'pl');

/** Diff importu względem bazy po slugu (docs/import-format.md §7). Czysta funkcja. */
export function diffImport(bundle: ImportBundle, existing: ExistingState): ImportPlan {
  const productsBySlug = new Map(existing.products.map((p) => [p.slug, p]));
  const productSlugById = new Map(existing.products.map((p) => [p.id, p.slug]));

  const products: ProductChange[] = bundle.products.map((next) => {
    const current = productsBySlug.get(next.slug);
    if (!current) return { kind: 'new', slug: next.slug, name: next.name, next, changes: [] };
    const changes = fieldChanges(PRODUCT_FIELDS, current, next);
    return {
      kind:
        current.archivedAt !== undefined ? 'restore' : changes.length > 0 ? 'changed' : 'unchanged',
      slug: next.slug,
      name: next.name,
      existing: current,
      next,
      changes,
    };
  });
  const inFile = new Set(bundle.products.map((p) => p.slug));
  for (const current of existing.products) {
    if (current.archivedAt === undefined && !inFile.has(current.slug)) {
      products.push({
        kind: 'archive',
        slug: current.slug,
        name: current.name,
        existing: current,
        changes: [],
      });
    }
  }

  const ingredientsByRecipe = new Map<string, IngredientRow[]>();
  for (const i of bundle.ingredients) {
    ingredientsByRecipe.set(i.recipeSlug, [...(ingredientsByRecipe.get(i.recipeSlug) ?? []), i]);
  }
  const existingIngredients = (recipe: Recipe) =>
    (existing.ingredientsByRecipe.get(recipe.id) ?? []).map((i) => ({
      productSlug: productSlugById.get(i.productId) ?? i.productId,
      quantity: i.quantity,
    }));

  const recipesBySlug = new Map(existing.recipes.map((r) => [r.slug, r]));
  const recipes: RecipeChange[] = bundle.recipes.map((next) => {
    const nextIngredients = ingredientsByRecipe.get(next.slug) ?? [];
    const current = recipesBySlug.get(next.slug);
    if (!current) {
      return {
        kind: 'new',
        slug: next.slug,
        name: next.name,
        next,
        nextIngredients,
        existingIngredientSlugs: [],
        changes: [],
      };
    }
    const before = existingIngredients(current);
    const changes = [
      ...fieldChanges(RECIPE_FIELDS, current, next),
      ...ingredientChanges(before, nextIngredients),
    ];
    return {
      kind:
        current.archivedAt !== undefined ? 'restore' : changes.length > 0 ? 'changed' : 'unchanged',
      slug: next.slug,
      name: next.name,
      existing: current,
      next,
      nextIngredients,
      existingIngredientSlugs: before.map((i) => i.productSlug),
      changes,
    };
  });
  const recipesInFile = new Set(bundle.recipes.map((r) => r.slug));
  for (const current of existing.recipes) {
    if (current.archivedAt === undefined && !recipesInFile.has(current.slug)) {
      recipes.push({
        kind: 'archive',
        slug: current.slug,
        name: current.name,
        existing: current,
        nextIngredients: [],
        existingIngredientSlugs: existingIngredients(current).map((i) => i.productSlug),
        changes: [],
      });
    }
  }

  return { products: products.sort(byName), recipes: recipes.sort(byName) };
}

/** Skład jako zbiór par (produkt, ilość); każda różnica to osobna pozycja diffu. */
function ingredientChanges(
  before: readonly { productSlug: string; quantity: number }[],
  after: readonly { productSlug: string; quantity: number }[],
): FieldChange[] {
  const b = new Map(before.map((i) => [i.productSlug, i.quantity]));
  const a = new Map(after.map((i) => [i.productSlug, i.quantity]));
  return [...new Set([...b.keys(), ...a.keys()])].sort().flatMap((slug) => {
    const [was, will] = [b.get(slug), a.get(slug)];
    return was === will
      ? []
      : [{ label: `składnik ${slug}`, before: format(was), after: format(will) }];
  });
}

/** Archiwizacja produktu jest zablokowana, gdy używa go przepis aktywny po imporcie (§7). */
export function archiveBlockers(plan: ImportPlan, exclusions: ArchiveExclusions): ImportIssue[] {
  const archived = new Set(
    plan.products
      .filter((p) => p.kind === 'archive' && !exclusions.products.has(p.slug))
      .map((p) => p.slug),
  );
  if (archived.size === 0) return [];

  const issues: ImportIssue[] = [];
  for (const recipe of plan.recipes) {
    const staysActive = recipe.kind !== 'archive' || exclusions.recipes.has(recipe.slug);
    if (!staysActive) continue;
    const uses =
      recipe.kind === 'archive'
        ? recipe.existingIngredientSlugs
        : recipe.nextIngredients.map((i) => i.productSlug);
    for (const slug of uses) {
      if (archived.has(slug)) {
        issues.push({
          file: 'products.csv',
          level: 'critical',
          message: `produkt "${slug}" nie może zostać zarchiwizowany – używa go aktywny przepis "${recipe.slug}"`,
        });
      }
    }
  }
  return issues;
}

export type ChangeCounts = Readonly<Record<ChangeKind, number>>;

export function countChanges(
  changes: readonly { kind: ChangeKind; slug: string }[],
  excluded: ReadonlySet<string> = new Set(),
): ChangeCounts {
  const counts: Record<ChangeKind, number> = {
    new: 0,
    changed: 0,
    unchanged: 0,
    archive: 0,
    restore: 0,
  };
  for (const c of changes) if (!(c.kind === 'archive' && excluded.has(c.slug))) counts[c.kind]++;
  return counts;
}
