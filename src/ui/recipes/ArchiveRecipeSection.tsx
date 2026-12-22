import { Archive, ArchiveRestore } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  archiveRecipe,
  recipePlanUsage,
  restoreRecipe,
  type RecipePlanUsage,
} from '../../application/recipes/archive-recipe';
import type { Recipe } from '../../domain/model';
import { plural } from '../../domain/shared/plural';
import { BottomSheet } from '../components/BottomSheet';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { useUndoToast } from '../toast/useUndoToast';

function warnings({ currentWeek, futureWeeks }: RecipePlanUsage): string[] {
  return [
    ...(currentWeek
      ? [
          `Jest w planie tego tygodnia (ugotowane ${String(currentWeek.portionsDone)} z ${String(currentWeek.portions)} porcji) — tam zostanie.`,
        ]
      : []),
    ...(futureWeeks > 0
      ? [
          `Zniknie z ${String(futureWeeks)} ${plural(futureWeeks, 'planu', 'planów', 'planów')} kolejnych tygodni.`,
        ]
      : []),
  ];
}

/** Archiwizacja (US-3.5) i przywrócenie przepisu w szczegółach. */
export function ArchiveRecipeSection({
  recipe,
  back,
}: {
  readonly recipe: Recipe;
  readonly back: string;
}) {
  const services = useServices();
  const toast = useToast();
  const showUndo = useUndoToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<string[]>();

  const archive = async () => {
    setBusy(true);
    const result = await archiveRecipe(services, { recipeId: recipe.id });
    setBusy(false);
    setConfirming(undefined);
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    const message = `Zarchiwizowano: ${recipe.name}`;
    // Usuniętych pozycji przyszłych planów przywrócenie nie odtwarza — wtedy bez „Cofnij”.
    if (result.value.removedFromWeeks > 0) toast.show(message, 'success');
    else {
      showUndo(
        message,
        () => restoreRecipe(services, { recipeId: recipe.id }),
        `Przywrócono: ${recipe.name}`,
      );
    }
    void navigate(back);
  };

  const start = async () => {
    const found = warnings(await recipePlanUsage(services, recipe.id));
    if (found.length > 0) setConfirming(found);
    else await archive();
  };

  const restore = async () => {
    setBusy(true);
    const result = await restoreRecipe(services, { recipeId: recipe.id });
    setBusy(false);
    if (result.ok) toast.show(`Przywrócono: ${recipe.name}`, 'success');
    else toast.showError(result.error);
  };

  const button =
    'flex min-h-12 items-center justify-center gap-2 rounded-xl border border-neutral-300 font-semibold text-neutral-700 active:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300 dark:active:bg-neutral-800';

  if (recipe.archivedAt !== undefined) {
    return (
      <button type="button" disabled={busy} onClick={() => void restore()} className={button}>
        <ArchiveRestore aria-hidden="true" className="size-5" />
        Przywróć przepis
      </button>
    );
  }
  return (
    <section
      aria-labelledby="archive-recipe-heading"
      className="mt-4 flex flex-col gap-2 border-t border-neutral-200 pt-6 dark:border-neutral-800"
    >
      <h2 id="archive-recipe-heading" className="text-sm font-semibold text-neutral-500 uppercase">
        Nie robię już tego przepisu
      </h2>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Zniknie z listy przepisów i wyboru do planu; historia gotowania zostaje. Przywrócisz go w
        Więcej → Archiwum.
      </p>
      <button type="button" disabled={busy} onClick={() => void start()} className={button}>
        <Archive aria-hidden="true" className="size-5" />
        Archiwizuj przepis
      </button>
      {confirming && (
        <BottomSheet
          title={`Zarchiwizować „${recipe.name}”?`}
          description={confirming.join(' ')}
          onClose={() => {
            if (!busy) setConfirming(undefined);
          }}
        >
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void archive()}
              className="min-h-12 rounded-xl bg-neutral-800 px-4 font-semibold text-white active:bg-neutral-900 disabled:opacity-60 dark:bg-neutral-200 dark:text-neutral-900"
            >
              Archiwizuj
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirming(undefined);
              }}
              className="min-h-12 rounded-xl px-4 font-semibold text-neutral-700 active:bg-neutral-100 dark:text-neutral-300 dark:active:bg-neutral-800"
            >
              Anuluj
            </button>
          </div>
        </BottomSheet>
      )}
    </section>
  );
}
