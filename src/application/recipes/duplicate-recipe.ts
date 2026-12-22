import type { Id, Recipe } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import { unarchived } from '../../domain/shared/archive';
import { slugify } from '../../domain/slug';
import type { AppServices } from '../services';
import { RECIPE_NAME_MAX_LENGTH } from './recipe-form';

const COPY_SUFFIX = / \(kopia(?: \d+)?\)$/;

/** „Burrito” → „Burrito (kopia)”, potem „Burrito (kopia 2)”; kopia kopii nie dokłada dopisków. */
function copyName(name: string, attempt: number): string {
  const suffix = attempt === 1 ? ' (kopia)' : ` (kopia ${String(attempt)})`;
  const base = name.replace(COPY_SUFFIX, '');
  return base.slice(0, RECIPE_NAME_MAX_LENGTH - suffix.length).trimEnd() + suffix;
}

/**
 * Kopia przepisu jako baza wariantu (US-3.4): te same dane i składniki, nowe id i slug.
 * Kopia zarchiwizowanego przepisu jest aktywna.
 */
export async function duplicateRecipe(
  services: Pick<AppServices, 'recipes' | 'unitOfWork' | 'ids' | 'clock'>,
  { recipeId }: { readonly recipeId: Id },
): Promise<Result<Recipe, DomainError>> {
  const { recipes, unitOfWork, ids, clock } = services;
  return unitOfWork.run(async () => {
    const source = await recipes.getById(recipeId);
    if (!source) return err({ code: 'RECIPE_NOT_FOUND', message: 'Nie znaleziono przepisu' });

    let attempt = 1;
    while (await recipes.getBySlug(slugify(copyName(source.name, attempt)))) attempt++;
    const name = copyName(source.name, attempt);

    const copy: Recipe = {
      ...unarchived(source),
      id: ids.next(),
      slug: slugify(name),
      name,
      updatedAt: clock.now(),
    };
    const ingredients = await recipes.getIngredients(source.id);
    await recipes.save(copy);
    await recipes.replaceIngredients(
      copy.id,
      ingredients.map((i) => ({ ...i, id: ids.next(), recipeId: copy.id })),
    );
    return ok(copy);
  });
}
