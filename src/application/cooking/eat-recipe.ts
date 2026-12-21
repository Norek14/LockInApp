import type { Id, StockMovement } from '../../domain/model';
import { MAX_SERVINGS } from '../../domain/recipe-scaling';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';
import { consumeRecipe, type ConsumeServices } from './consume-recipe';

/**
 * „Zjadłem” spoza planu (US-5.2): składniki schodzą ze stanu z powodem EAT, plan się nie
 * zmienia. Ta sama logika zużycia co „Ugotowałem” (`consumeRecipe`).
 */
export async function eatRecipe(
  services: ConsumeServices & Pick<AppServices, 'unitOfWork'>,
  { recipeId, portions }: { readonly recipeId: Id; readonly portions: number },
): Promise<Result<StockMovement[], DomainError>> {
  if (!Number.isInteger(portions) || portions < 1 || portions > MAX_SERVINGS) {
    return err({
      code: 'EAT_INVALID_PORTIONS',
      message: `Liczba porcji musi być od 1 do ${String(MAX_SERVINGS)}`,
    });
  }
  return services.unitOfWork.run(async () => {
    if (!(await services.recipes.getById(recipeId))) {
      return err({ code: 'RECIPE_NOT_FOUND', message: 'Nie znaleziono przepisu' });
    }
    return ok(
      await consumeRecipe(services, { recipeId, portions, reason: 'EAT', refId: recipeId }),
    );
  });
}
