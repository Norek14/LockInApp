import { FileUp } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import {
  applyPlanFile,
  readPlanFile,
  type PlanPreview,
} from '../../application/training/plan-file';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { ConfirmSheet } from './ConfirmSheet';

function summary({ newExercises, newWorkouts, replacedWorkouts }: PlanPreview): string {
  return [
    `Nowe ćwiczenia: ${String(newExercises)}.`,
    newWorkouts.length > 0 && `Nowe treningi: ${newWorkouts.join(', ')}.`,
    replacedWorkouts.length > 0 && `Zmienią się treningi: ${replacedWorkouts.join(', ')}.`,
    'Zapisane wyniki i pozostałe treningi zostają.',
  ]
    .filter((line) => line !== false)
    .join(' ');
}

/** Wczytanie planu z pliku JSON: walidacja → podsumowanie → zapis (US-10.11). */
export function PlanFileButton() {
  const services = useServices();
  const toast = useToast();
  const [pending, setPending] = useState<PlanPreview>();

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const text = await file.text();
    // Ten sam plik wybrany ponownie też ma wywołać `change`.
    input.value = '';
    const result = await readPlanFile(services, text);
    if (result.ok) setPending(result.value);
    else toast.showError(result.error);
  };

  return (
    <>
      <label className="mt-4 flex min-h-11 cursor-pointer items-center justify-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400">
        <FileUp aria-hidden="true" className="size-5" />
        Wczytaj plan z pliku
        <input
          type="file"
          accept=".json,application/json"
          aria-label="Wybierz plik planu"
          className="sr-only"
          onChange={(event) => void onFile(event)}
        />
      </label>
      {pending && (
        <ConfirmSheet
          title="Wczytać plan?"
          description={summary(pending)}
          confirmLabel="Wczytaj"
          cancelLabel="Anuluj"
          onConfirm={async () => {
            await applyPlanFile(services, pending.plan);
            setPending(undefined);
            toast.show('Wczytano plan', 'success');
          }}
          onClose={() => {
            setPending(undefined);
          }}
        />
      )}
    </>
  );
}
