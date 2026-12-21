import { cookPlanItem } from '../../application/cooking/cook-plan-item';
import { undoCook } from '../../application/cooking/undo-cook';
import type { Id } from '../../domain/model';
import { portionsAccusative, portionsText } from '../../domain/shared/plural';
import { ConsumeSheet } from '../cooking/ConsumeSheet';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { useUndoToast } from '../toast/useUndoToast';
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
  const showUndo = useUndoToast();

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
    const batchId = result.value.movements[0]?.batchId;
    showUndo(
      `${name}: ugotowano ${portionsAccusative(portions)}`,
      () => undoCook(services, { weekPlanId, recipeId: item.recipeId, portions, batchId }),
      `Cofnięto gotowanie: ${name}`,
    );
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
