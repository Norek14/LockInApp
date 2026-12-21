import { ArchiveRestore } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import {
  readBackup,
  restoreBackup,
  type ValidBackup,
} from '../../application/backup/restore-backup';
import { plural } from '../../domain/shared/plural';
import { BottomSheet } from '../components/BottomSheet';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { formatBackupDateTime } from './format';

const count = (n: number, one: string, few: string, many: string) =>
  `${String(n)} ${plural(n, one, few, many)}`;

function contentsSummary({ tables }: ValidBackup): string {
  return [
    count(tables.products.length, 'produkt', 'produkty', 'produktów'),
    count(tables.recipes.length, 'przepis', 'przepisy', 'przepisów'),
    count(tables.weekPlans.length, 'plan tygodnia', 'plany tygodnia', 'planów tygodnia'),
  ].join(', ');
}

/** Przywracanie z pliku kopii (US-8.2): walidacja → potwierdzenie → zastąpienie danych. */
export function RestoreSection() {
  const services = useServices();
  const toast = useToast();
  const [reading, setReading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState<ValidBackup>();

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Ten sam plik wybrany ponownie też ma wywołać `change`.
    input.value = '';
    if (!file) return;
    setError(undefined);
    setReading(true);
    try {
      const result = await readBackup(services, await file.text());
      if (result.ok) setPending(result.value);
      else setError(result.error.message);
    } finally {
      setReading(false);
    }
  };

  const confirm = async (backup: ValidBackup) => {
    setRestoring(true);
    try {
      const result = await restoreBackup(services, backup);
      if (!result.ok) {
        setPending(undefined);
        setError(result.error.message);
        return;
      }
      setPending(undefined);
      toast.show(`Przywrócono kopię z ${formatBackupDateTime(backup.exportedAt)}`, 'success');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <section aria-labelledby="restore-heading" className="flex flex-col gap-3">
      <h2 id="restore-heading" className="text-lg font-semibold">
        Przywracanie
      </h2>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Po wyczyszczeniu przeglądarki albo na nowym telefonie wybierz plik{' '}
        <code>kuchnia-backup-….json</code>. Przed zapisem sprawdzimy plik i poprosimy o
        potwierdzenie.
      </p>
      <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-400 px-4 font-semibold text-emerald-700 active:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-400 dark:active:bg-emerald-950">
        <ArchiveRestore aria-hidden="true" className="size-5" />
        {reading ? 'Sprawdzam plik…' : 'Przywróć z pliku'}
        <input
          type="file"
          accept=".json,application/json"
          aria-label="Wybierz plik kopii"
          className="sr-only"
          disabled={reading || restoring}
          onChange={(event) => void onFile(event)}
        />
      </label>
      {error !== undefined && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {error}. Bieżące dane pozostały bez zmian.
        </p>
      )}

      {pending && (
        <BottomSheet
          title="Zastąpić wszystkie dane?"
          description={`Kopia z ${formatBackupDateTime(pending.exportedAt)}: ${contentsSummary(pending)}. Obecne produkty, przepisy, plany i stan spiżarni zostaną zastąpione.`}
          onClose={() => {
            if (!restoring) setPending(undefined);
          }}
        >
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={restoring}
              onClick={() => void confirm(pending)}
              className="min-h-12 rounded-xl bg-red-600 px-4 font-semibold text-white active:bg-red-700 disabled:opacity-60"
            >
              {restoring ? 'Przywracam…' : 'Zastąp dane'}
            </button>
            <button
              type="button"
              disabled={restoring}
              onClick={() => {
                setPending(undefined);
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
