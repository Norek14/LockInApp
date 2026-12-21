import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { AppServices } from '../services';
import { targetsFormSchema, type TargetsFormValues, type TargetsInput } from './targets-form';

/** Zapisuje cele dzienne i liczbę posiłków w ustawieniach (jedna transakcja). */
export async function saveTargets(
  services: Pick<AppServices, 'settings' | 'unitOfWork'>,
  values: TargetsFormValues,
): Promise<Result<TargetsInput, DomainError>> {
  const parsed = targetsFormSchema.safeParse(values);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    return err({ code: 'TARGETS_INVALID', message: issue?.message ?? 'Niepoprawne cele' });
  }
  const targets = parsed.data;
  await services.unitOfWork.run(async () => {
    await services.settings.set('macroTargets', targets.macroTargets);
    await services.settings.set('mealsPerDay', targets.mealsPerDay);
  });
  return ok(targets);
}
