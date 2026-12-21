import { DatabaseBackup } from 'lucide-react';
import { Screen } from '../components/Screen';
import { MORE_PATH } from '../settings/paths';
import { formatBackupDateTime } from './format';
import { RestoreSection } from './RestoreSection';
import { useExportBackup } from './useExportBackup';
import { useLastBackupAt } from './useLastBackupAt';

/** Kopia zapasowa (`/wiecej/kopia`) — eksport (US-8.1) i przywracanie (US-8.2). */
export function BackupScreen() {
  const lastBackupAt = useLastBackupAt();
  const { exporting, run } = useExportBackup();

  return (
    <Screen title="Kopia zapasowa" backTo={MORE_PATH}>
      <div className="flex flex-col gap-6 pb-24">
        <section aria-labelledby="export-heading" className="flex flex-col gap-3">
          <h2 id="export-heading" className="text-lg font-semibold">
            Eksport
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Dane są tylko w tej przeglądarce. Zapisz je do pliku — na iPhonie wybierz „Zachowaj w
            Plikach” i folder w iCloud Drive.
          </p>
          <p role="status" className="text-sm font-medium">
            {lastBackupAt === undefined
              ? 'Sprawdzam…'
              : lastBackupAt === null
                ? 'Nie masz jeszcze kopii zapasowej'
                : `Ostatnia kopia: ${formatBackupDateTime(lastBackupAt)}`}
          </p>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void run()}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
          >
            <DatabaseBackup aria-hidden="true" className="size-5" />
            {exporting ? 'Przygotowuję kopię…' : 'Eksportuj kopię'}
          </button>
        </section>
        <RestoreSection />
      </div>
    </Screen>
  );
}
