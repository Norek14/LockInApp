import type { Id, Product, Recipe, RecipeIngredient } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';
import {
  archiveBlockers,
  countChanges,
  type ArchiveExclusions,
  type ChangeCounts,
  type ImportPlan,
} from './diff';
import type { ProductRow, RecipeRow } from './types';

export interface ImportSummary {
  readonly products: ChangeCounts;
  readonly recipes: ChangeCounts;
}

function withoutLine<T extends { line: number }>(row: T): Omit<T, 'line'> {
  const copy: Partial<T> = { ...row };
  delete copy.line;
  return copy as Omit<T, 'line'>;
}

const toProduct = (row: ProductRow, id: Id): Product => ({ ...withoutLine(row), id });
const toRecipe = (row: RecipeRow, id: Id, updatedAt: number): Recipe => ({
  ...withoutLine(row),
  id,
  updatedAt,
});

/**
 * Zapis importu (US-1.2, §7) w jednej transakcji: insert nowych (nowe UUID), update zmienionych
 * (to samo id), archiwizacja i przywracanie. Pozycje „Bez zmian” nie są zapisywane.
 */
export async function applyImport(
  services: Pick<AppServices, 'products' | 'recipes' | 'unitOfWork' | 'ids' | 'clock'>,
  plan: ImportPlan,
  exclusions: ArchiveExclusions,
): Promise<Result<ImportSummary, DomainError>> {
  const [blocker] = archiveBlockers(plan, exclusions);
  if (blocker) return err({ code: 'IMPORT_ARCHIVE_BLOCKED', message: blocker.message });

  const now = services.clock.now();
  const productIds = new Map<string, Id>();
  const products: Product[] = [];
  for (const change of plan.products) {
    const { kind, existing, next, slug } = change;
    if (existing) productIds.set(slug, existing.id);
    if (kind === 'new' && next) {
      const id = services.ids.next();
      productIds.set(slug, id);
      products.push(toProduct(next, id));
    } else if ((kind === 'changed' || kind === 'restore') && existing && next) {
      products.push(toProduct(next, existing.id));
    } else if (kind === 'archive' && existing && !exclusions.products.has(slug)) {
      products.push({ ...existing, archivedAt: now });
    }
  }

  const recipes: Recipe[] = [];
  const ingredients = new Map<Id, RecipeIngredient[]>();
  for (const change of plan.recipes) {
    const { kind, existing, next, slug } = change;
    if ((kind === 'new' || kind === 'changed' || kind === 'restore') && next) {
      const recipeId = existing?.id ?? services.ids.next();
      recipes.push(toRecipe(next, recipeId, now));
      ingredients.set(
        recipeId,
        change.nextIngredients.map((i) => {
          const productId = productIds.get(i.productSlug);
          if (productId === undefined)
            throw new Error(`Brak produktu "${i.productSlug}" w planie importu`);
          return { id: services.ids.next(), recipeId, productId, quantity: i.quantity };
        }),
      );
    } else if (kind === 'archive' && existing && !exclusions.recipes.has(slug)) {
      recipes.push({ ...existing, archivedAt: now });
    }
  }

  // Kilka zapisów zbiorczych zamiast setek pojedynczych (IndexedDB w WebKit jest wolne per żądanie).
  await services.unitOfWork.run(async () => {
    if (products.length > 0) await services.products.saveMany(products);
    if (recipes.length > 0) await services.recipes.saveMany(recipes);
    if (ingredients.size > 0) await services.recipes.replaceIngredientsOfRecipes(ingredients);
  });

  return ok({
    products: countChanges(plan.products, exclusions.products),
    recipes: countChanges(plan.recipes, exclusions.recipes),
  });
}
