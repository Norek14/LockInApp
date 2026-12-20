import type { Id, Recipe, RecipeIngredient } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';
import { freeSlug } from '../shared/free-slug';
import { recipeFormSchema, type RecipeFormValues } from './recipe-form';

export interface SaveRecipeCommand {
  /** Brak = nowy przepis. */
  readonly id?: Id;
  readonly values: RecipeFormValues;
}

/**
 * Dodaje lub edytuje przepis razem ze składnikami w jednej transakcji (US-3.3).
 * Nowy dostaje slug z nazwy; przy edycji id i slug zostają (klucz importu), a składniki
 * zachowują swoje id, jeśli produkt już był w przepisie.
 */
export async function saveRecipe(
  services: Pick<AppServices, 'recipes' | 'products' | 'unitOfWork' | 'ids' | 'clock'>,
  command: SaveRecipeCommand,
): Promise<Result<Recipe, DomainError>> {
  const parsed = recipeFormSchema.safeParse(command.values);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    return err({ code: 'RECIPE_INVALID', message: issue?.message ?? 'Niepoprawne dane przepisu' });
  }
  const { ingredients: rows, fridgeDays, ...fields } = parsed.data;
  const { recipes, products, unitOfWork, ids, clock } = services;

  return unitOfWork.run(async () => {
    const found = await Promise.all(rows.map((row) => products.getById(row.productId)));
    if (found.some((product) => product === undefined)) {
      return err({
        code: 'RECIPE_UNKNOWN_PRODUCT',
        message: 'Składnik wskazuje na nieznany produkt',
      });
    }

    let identity: Pick<Recipe, 'id' | 'slug' | 'archivedAt'>;
    let previousIds = new Map<Id, Id>();
    if (command.id === undefined) {
      const slug = await freeSlug(fields.name, async (candidate) =>
        Boolean(await recipes.getBySlug(candidate)),
      );
      identity = { id: ids.next(), slug };
    } else {
      const existing = await recipes.getById(command.id);
      if (existing === undefined) {
        return err({ code: 'RECIPE_NOT_FOUND', message: 'Nie znaleziono przepisu' });
      }
      identity = {
        id: existing.id,
        slug: existing.slug,
        ...(existing.archivedAt !== undefined && { archivedAt: existing.archivedAt }),
      };
      const previous = await recipes.getIngredients(existing.id);
      previousIds = new Map(previous.map((i) => [i.productId, i.id]));
    }

    const recipe: Recipe = {
      ...identity,
      ...fields,
      ...(fridgeDays !== undefined && { fridgeDays }),
      updatedAt: clock.now(),
    };
    const ingredients: RecipeIngredient[] = rows.map(({ productId, quantity }) => ({
      id: previousIds.get(productId) ?? ids.next(),
      recipeId: recipe.id,
      productId,
      quantity,
    }));
    await recipes.save(recipe);
    await recipes.replaceIngredients(recipe.id, ingredients);
    return ok(recipe);
  });
}
