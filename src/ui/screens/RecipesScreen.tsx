import { Plus } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { Screen } from '../components/Screen';
import { backState, NEW_RECIPE_PATH } from '../recipes/paths';
import { RecipeList } from '../recipes/RecipeList';
import { useRecipeSummaries } from '../recipes/useRecipeSummaries';

export function RecipesScreen() {
  const summaries = useRecipeSummaries();
  const { search } = useLocation();
  return (
    <Screen
      title="Przepisy"
      action={
        <Link
          to={NEW_RECIPE_PATH}
          state={backState(search)}
          aria-label="Dodaj przepis"
          className="-mr-2 flex size-11 items-center justify-center text-emerald-700 dark:text-emerald-400"
        >
          <Plus aria-hidden="true" className="size-7" />
        </Link>
      }
    >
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
