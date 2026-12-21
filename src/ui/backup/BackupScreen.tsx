import { DatabaseBackup } from 'lucide-react';
import { useState } from 'react';
import { exportBackup } from '../../application/backup/export-backup';
import { Screen } from '../components/Screen';
import { useServices } from '../services/services-context';
import { MORE_PATH } from '../settings/paths';
import { useToast } from '../toast/toast-context';
import { formatBackupDateTime } from './format';
import { RestoreSection } from './RestoreSection';
import { useLastBackupAt } from './useLastBackupAt';

/** Kopia zapasowa (`/wiecej/kopia`) — eksport (US-8.1) i przywracanie (US-8.2). */
export function BackupScreen() {
  const services = useServices();
  const toast = useToast();
  const lastBackupAt = useLastBackupAt();
  const [exporting, setExporting] = useState(false);

  const onExport = async () => {
    setExporting(true);
    try {
      const result = await exportBackup(services);
      if (!result.ok) {
        toast.showError(result.error);
        return;
      }
      if (result.value.outcome === 'saved') {
        toast.show(`Zapisano kopię: ${result.value.fileName}`, 'success');
      }
    } finally {
      setExporting(false);
    }
  };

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
            onClick={() => void onExport()}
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
