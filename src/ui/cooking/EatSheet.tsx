import { eatRecipe } from '../../application/cooking/eat-recipe';
import type { Recipe } from '../../domain/model';
import { MAX_SERVINGS } from '../../domain/recipe-scaling';
import { portionsAccusative } from '../../domain/shared/plural';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { ConsumeSheet } from './ConsumeSheet';

interface EatSheetProps {
  readonly recipe: Pick<Recipe, 'id' | 'name'>;
  readonly onClose: () => void;
}

/** „Zjadłem” spoza planu (US-5.2): domyślnie 1 porcja, plan bez zmian. */
export function EatSheet({ recipe, onClose }: EatSheetProps) {
  const services = useServices();
  const toast = useToast();

  const eat = async (portions: number) => {
    const result = await eatRecipe(services, { recipeId: recipe.id, portions });
    if (!result.ok) {
      toast.showError(result.error);
      return false;
    }
    toast.show(`${recipe.name}: zjedzono ${portionsAccusative(portions)}`, 'success');
    return true;
  };

  return (
    <ConsumeSheet
      title={`Zjadłem: ${recipe.name}`}
      description="Spoza planu — plan tygodnia się nie zmieni"
      recipeId={recipe.id}
      initialPortions={1}
      maxPortions={MAX_SERVINGS}
      stepperLabels={{
        group: 'Zjedzone porcje',
        decrement: 'Mniej zjedzonych porcji',
        increment: 'Więcej zjedzonych porcji',
      }}
      confirmLabel={(portions) => `Zjadłem ${portionsAccusative(portions)}`}
      onConfirm={eat}
      onClose={onClose}
    />
  );
}
