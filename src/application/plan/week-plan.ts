import type { Id, IsoDate, WeekPlan, WeekPlanItem } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { portionsAccusative } from '../../domain/shared/plural';
import { err, ok, type Result } from '../../domain/shared/result';
import { isIsoDate, mondayOf } from '../../domain/week';
import type { AppServices } from '../services';

type PlanServices = Pick<AppServices, 'weekPlans' | 'recipes' | 'unitOfWork' | 'ids' | 'clock'>;

/** Górna granica porcji jednej pozycji planu (meal prep na tydzień, z zapasem). */
export const MAX_PLAN_PORTIONS = 50;

/**
 * Plan tygodnia zaczynającego się w `weekStart`; jeśli go nie ma — tworzy pusty (US-6.1).
 * Dzień inny niż poniedziałek jest błędem: plan zawsze wskazuje początek tygodnia.
 */
export async function getOrCreateWeekPlan(
  services: PlanServices,
  weekStart: IsoDate,
): Promise<Result<WeekPlan, DomainError>> {
  if (!isIsoDate(weekStart) || mondayOf(weekStart) !== weekStart) {
    return err({
      code: 'PLAN_INVALID_WEEK',
      message: 'Tydzień planu musi zaczynać się w poniedziałek',
    });
  }
  const { weekPlans, unitOfWork, ids, clock } = services;
  return unitOfWork.run(async () => {
    const existing = await weekPlans.getByWeekStart(weekStart);
    if (existing) return ok(existing);
    const plan: WeekPlan = { id: ids.next(), weekStart, updatedAt: clock.now() };
    await weekPlans.save(plan);
    return ok(plan);
  });
}

export interface SetPlanItemPortionsCommand {
  readonly weekPlanId: Id;
  readonly recipeId: Id;
  /** 0 = usuń pozycję z planu. */
  readonly portions: number;
}

/**
 * Ustawia liczbę porcji przepisu w planie: dodaje pozycję, zmienia ją albo usuwa (0).
 * Nie schodzi poniżej porcji już ugotowanych — te zostały zdjęte ze spiżarni.
 */
export async function setPlanItemPortions(
  services: PlanServices,
  { weekPlanId, recipeId, portions }: SetPlanItemPortionsCommand,
): Promise<Result<WeekPlanItem | null, DomainError>> {
  if (!Number.isInteger(portions) || portions < 0 || portions > MAX_PLAN_PORTIONS) {
    return err({
      code: 'PLAN_INVALID_PORTIONS',
      message: `Liczba porcji musi być od 0 do ${String(MAX_PLAN_PORTIONS)}`,
    });
  }
  const { weekPlans, recipes, unitOfWork, ids, clock } = services;
  return unitOfWork.run(async () => {
    const plan = await weekPlans.getById(weekPlanId);
    if (!plan) return err({ code: 'PLAN_NOT_FOUND', message: 'Nie znaleziono planu tygodnia' });
    const items = await weekPlans.listItems(weekPlanId);
    const existing = items.find((item) => item.recipeId === recipeId);

    if (portions === 0) {
      if (!existing) return ok(null);
      if (existing.portionsDone > 0) return tooFew(existing.portionsDone);
      await weekPlans.deleteItem(existing.id);
      await weekPlans.save({ ...plan, updatedAt: clock.now() });
      return ok(null);
    }

    if (!existing && !(await recipes.getById(recipeId))) {
      return err({ code: 'PLAN_UNKNOWN_RECIPE', message: 'Nie znaleziono przepisu' });
    }
    if (existing && portions < existing.portionsDone) return tooFew(existing.portionsDone);

    const item: WeekPlanItem = existing
      ? { ...existing, portions }
      : { id: ids.next(), weekPlanId, recipeId, portions, portionsDone: 0 };
    await weekPlans.saveItem(item);
    await weekPlans.save({ ...plan, updatedAt: clock.now() });
    return ok(item);
  });
}

const tooFew = (done: number): Result<never, DomainError> =>
  err({
    code: 'PLAN_BELOW_COOKED',
    message: `Ugotowano już ${portionsAccusative(done)} — mniej się nie da`,
  });
