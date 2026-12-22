import { cookPlanItem } from '../../application/cooking/cook-plan-item';
import type { Id } from '../../domain/model';
import { portionsAccusative, portionsText } from '../../domain/shared/plural';
import { ConsumeSheet } from '../cooking/ConsumeSheet';
import { useServices } from '../services/services-context';
import { BRIEF_TOAST_MS } from '../toast/ToastProvider';
import { useToast } from '../toast/toast-context';
import type { PlanEntry } from './useWeekPlan';

interface CookSheetProps {
  readonly weekPlanId: Id;
  readonly entry: PlanEntry;
  readonly onClose: () => void;
}

/** „Ugotowałem N porcji” (US-5.1): domyślnie porcje pozostałe w planie. */
export function CookSheet({ weekPlanId, entry, onClose }: CookSheetProps) {
  const { item, recipe } = entry;
  const name = recipe?.name ?? 'Usunięty przepis';
  const remaining = item.portions - item.portionsDone;
  const services = useServices();
  const toast = useToast();

  const cook = async (portions: number) => {
    const result = await cookPlanItem(services, {
      weekPlanId,
      recipeId: item.recipeId,
      portions,
    });
    if (!result.ok) {
      toast.showError(result.error);
      return false;
    }
    // Po przeglądzie MVP: pasek znika po 1 s i nie ma „Cofnij” — zasłaniał plan.
    toast.show(`${name}: ugotowano ${portionsAccusative(portions)}`, 'success', {
      durationMs: BRIEF_TOAST_MS,
    });
    return true;
  };

  return (
    <ConsumeSheet
      title={`Ugotowałem: ${name}`}
      description={`Ugotowane ${String(item.portionsDone)} z ${portionsText(item.portions)}`}
      recipeId={item.recipeId}
      initialPortions={Math.max(1, remaining)}
      maxPortions={remaining}
      stepperLabels={{
        group: 'Ugotowane porcje',
        decrement: 'Mniej ugotowanych porcji',
        increment: 'Więcej ugotowanych porcji',
      }}
      confirmLabel={(portions) => `Ugotowałem ${portionsAccusative(portions)}`}
      onConfirm={cook}
      onClose={onClose}
    />
  );
}
