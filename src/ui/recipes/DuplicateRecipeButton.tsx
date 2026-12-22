import { Copy } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { duplicateRecipe } from '../../application/recipes/duplicate-recipe';
import type { Id } from '../../domain/model';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { editRecipePath } from './paths';

/** „Duplikuj” (US-3.4): kopia od razu otwiera się w edycji, bo jest bazą wariantu. */
export function DuplicateRecipeButton({
  recipeId,
  back,
}: {
  readonly recipeId: Id;
  readonly back: string;
}) {
  const services = useServices();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const duplicate = async () => {
    setBusy(true);
    const result = await duplicateRecipe(services, { recipeId });
    setBusy(false);
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    toast.show(`Utworzono: ${result.value.name}`, 'success');
    void navigate(editRecipePath(result.value.id), { state: { back } });
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void duplicate()}
      className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-neutral-300 font-semibold text-neutral-700 active:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300 dark:active:bg-neutral-800"
    >
      <Copy aria-hidden="true" className="size-5" />
      Duplikuj przepis
    </button>
  );
}
