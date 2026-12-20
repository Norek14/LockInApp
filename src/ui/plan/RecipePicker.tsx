import { Check } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Id } from '../../domain/model';
import { filterRecipes, roundMacros, type RecipeSummary } from '../../domain/recipe-summary';
import { FullScreenDialog } from '../components/FullScreenDialog';
import { SearchField } from '../components/SearchField';
import { formatNumber, RECIPE_CATEGORY_LABELS } from '../recipes/labels';
import { useRecipeSummaries } from '../recipes/useRecipeSummaries';

interface RecipePickerProps {
  /** Przepisy już w planie (oznaczone na liście). */
  readonly planned: ReadonlySet<Id>;
  readonly onPick: (summary: RecipeSummary) => void;
  readonly onClose: () => void;
}

/** Wybór przepisu do planu tygodnia: wyszukiwarka po aktywnych przepisach. */
export function RecipePicker({ planned, onPick, onClose }: RecipePickerProps) {
  const summaries = useRecipeSummaries();
  const [query, setQuery] = useState('');
  const visible = useMemo(
    () => (summaries ? filterRecipes(summaries, { query }) : []),
    [summaries, query],
  );

  return (
    <FullScreenDialog title="Dodaj do planu" onClose={onClose}>
      <SearchField value={query} onChange={setQuery} label="Szukaj przepisu" autoFocus />
      {summaries === undefined ? (
        <p role="status" className="py-6 text-center text-neutral-500">
          Wczytuję przepisy…
        </p>
      ) : visible.length === 0 ? (
        <p className="py-6 text-center text-neutral-600 dark:text-neutral-400">
          {summaries.length === 0
            ? 'Brak przepisów — dodaj je w zakładce Przepisy.'
            : 'Brak przepisów pasujących do wyszukiwania.'}
        </p>
      ) : (
        <ul
          aria-label="Przepisy do wyboru"
          className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
        >
          {visible.map((summary) => {
            const { recipe } = summary;
            const macros = roundMacros(summary.macros);
            return (
              <li key={recipe.id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(summary);
                  }}
                  className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left active:bg-neutral-100 dark:active:bg-neutral-800"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium">{recipe.name}</span>
                    <span className="text-sm text-neutral-500 tabular-nums">
                      {RECIPE_CATEGORY_LABELS[recipe.category]} · {macros.kcal} kcal ·{' '}
                      {formatNumber(macros.protein)} g białka
                    </span>
                  </span>
                  {planned.has(recipe.id) && (
                    <span className="flex shrink-0 items-center gap-1 text-sm text-emerald-700 dark:text-emerald-400">
                      <Check aria-hidden="true" className="size-4" />W planie
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </FullScreenDialog>
  );
}
