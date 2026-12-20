import { Screen } from '../components/Screen';
import { RecipeList } from '../recipes/RecipeList';
import { useRecipeSummaries } from '../recipes/useRecipeSummaries';

export function RecipesScreen() {
  const summaries = useRecipeSummaries();
  return (
    <Screen title="Przepisy">
      {summaries === undefined ? (
        <p role="status" className="py-8 text-center text-neutral-500">
          Wczytuję przepisy…
        </p>
      ) : (
        <RecipeList summaries={summaries} />
      )}
    </Screen>
  );
}
