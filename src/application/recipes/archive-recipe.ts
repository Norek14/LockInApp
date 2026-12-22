import type { Id, Recipe, WeekPlanItem } from '../../domain/model';
import { unarchived } from '../../domain/shared/archive';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import { weekStart } from '../../domain/week';
import type { AppServices } from '../services';

type Services = Pick<AppServices, 'recipes' | 'weekPlans' | 'clock' | 'unitOfWork'>;

const NOT_FOUND: DomainError = { code: 'RECIPE_NOT_FOUND', message: 'Nie znaleziono przepisu' };

export interface RecipePlanUsage {
  /** Pozycja w planie bieżącego tygodnia (zostaje — to historia gotowania). */
  readonly currentWeek: WeekPlanItem | undefined;
  /** Ile planów kolejnych tygodni ma ten przepis (z nich zniknie). */
  readonly futureWeeks: number;
}

/** Gdzie przepis jest w planach — do ostrzeżenia przed archiwizacją (US-3.5). */
export async function recipePlanUsage(
  services: Pick<AppServices, 'weekPlans' | 'clock'>,
  recipeId: Id,
): Promise<RecipePlanUsage> {
  const current = weekStart(services.clock.now());
  const plan = await services.weekPlans.getByWeekStart(current);
  const currentWeek = plan
    ? (await services.weekPlans.listItems(plan.id)).find((i) => i.recipeId === recipeId)
    : undefined;
  let futureWeeks = 0;
  for (const future of await services.weekPlans.listAfter(current)) {
    const items = await services.weekPlans.listItems(future.id);
    if (items.some((i) => i.recipeId === recipeId)) futureWeeks++;
  }
  return { currentWeek, futureWeeks };
}

export interface ArchivedRecipe {
  readonly recipe: Recipe;
  /** Z ilu planów kolejnych tygodni przepis zniknął. */
  readonly removedFromWeeks: number;
}

/**
 * Schowanie przepisu, którego nie chcę już robić (US-3.5): znika z listy przepisów, wyboru
 * do planu i planów kolejnych tygodni; bieżący tydzień i historia gotowania zostają.
 * Pozycje przyszłych tygodni z ugotowanymi porcjami też zostają (to już historia).
 */
export async function archiveRecipe(
  services: Services,
  { recipeId }: { readonly recipeId: Id },
): Promise<Result<ArchivedRecipe, DomainError>> {
  return services.unitOfWork.run(async () => {
    const recipe = await services.recipes.getById(recipeId);
    if (!recipe) return err(NOT_FOUND);
    if (recipe.archivedAt !== undefined) return ok({ recipe, removedFromWeeks: 0 });

    const now = services.clock.now();
    let removedFromWeeks = 0;
    for (const plan of await services.weekPlans.listAfter(weekStart(now))) {
      const item = (await services.weekPlans.listItems(plan.id)).find(
        (i) => i.recipeId === recipeId && i.portionsDone === 0,
      );
      if (!item) continue;
      await services.weekPlans.deleteItem(item.id);
      await services.weekPlans.save({ ...plan, updatedAt: now });
      removedFromWeeks++;
    }
    const archived: Recipe = { ...recipe, archivedAt: now, updatedAt: now };
    await services.recipes.save(archived);
    return ok({ recipe: archived, removedFromWeeks });
  });
}

/** Przywrócenie przepisu z „Archiwum” (do planów trzeba go dodać ponownie). */
export async function restoreRecipe(
  services: Pick<AppServices, 'recipes' | 'clock' | 'unitOfWork'>,
  { recipeId }: { readonly recipeId: Id },
): Promise<Result<Recipe, DomainError>> {
  return services.unitOfWork.run(async () => {
    const recipe = await services.recipes.getById(recipeId);
    if (!recipe) return err(NOT_FOUND);
    const restored: Recipe = { ...unarchived(recipe), updatedAt: services.clock.now() };
    await services.recipes.save(restored);
    return ok(restored);
  });
}
