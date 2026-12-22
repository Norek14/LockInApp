import { useLiveQuery } from 'dexie-react-hooks';
import { Archive } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  activeTemplatesUsing,
  archiveExercise,
  restoreExercise,
} from '../../application/training/archive-exercise';
import type { Exercise } from '../../domain/model';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { useUndoToast } from '../toast/useUndoToast';

/** „Archiwizuj ćwiczenie” w edycji — zablokowane, gdy jest w aktywnym planie. */
export function ArchiveExerciseSection({
  exercise,
  back,
}: {
  readonly exercise: Exercise;
  readonly back: string;
}) {
  const services = useServices();
  const toast = useToast();
  const showUndo = useUndoToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const usedIn = useLiveQuery(
    () => activeTemplatesUsing(services, exercise.id),
    [services, exercise.id],
  );

  const archive = async () => {
    setBusy(true);
    const result = await archiveExercise(services, { exerciseId: exercise.id });
    setBusy(false);
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    showUndo(
      `Zarchiwizowano: ${exercise.name}`,
      () => restoreExercise(services, { exerciseId: exercise.id }),
      `Przywrócono: ${exercise.name}`,
    );
    void navigate(back);
  };

  return (
    <section
      aria-labelledby="archive-exercise-heading"
      className="mt-8 flex flex-col gap-2 border-t border-neutral-200 pt-6 pb-24 dark:border-neutral-800"
    >
      <h2
        id="archive-exercise-heading"
        className="text-sm font-semibold text-neutral-500 uppercase"
      >
        Nie robię już tego ćwiczenia
      </h2>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {usedIn !== undefined && usedIn.length > 0
          ? `Jest w planie: ${usedIn.map((t) => t.name).join(', ')}. Usuń je stamtąd, żeby zarchiwizować.`
          : 'Zniknie z listy i z zamienników; zapisane wyniki zostają. Przywrócisz je w Więcej → Archiwum.'}
      </p>
      <button
        type="button"
        disabled={busy || usedIn === undefined || usedIn.length > 0}
        onClick={() => void archive()}
        className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-neutral-300 font-semibold text-neutral-700 active:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300 dark:active:bg-neutral-800"
      >
        <Archive aria-hidden="true" className="size-5" />
        Archiwizuj ćwiczenie
      </button>
    </section>
  );
}
