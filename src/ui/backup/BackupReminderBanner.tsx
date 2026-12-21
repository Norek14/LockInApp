import { DatabaseBackup } from 'lucide-react';
import { useId } from 'react';
import { snoozeBackupReminder } from '../../application/backup/snooze-backup-reminder';
import { plural } from '../../domain/shared/plural';
import { useServices } from '../services/services-context';
import { useBackupReminder } from './useBackupReminder';
import { useExportBackup } from './useExportBackup';

/** „Zrób kopię zapasową” na Planie, gdy ostatnia kopia jest starsza niż 7 dni (US-8.3). */
export function BackupReminderBanner() {
  const reminder = useBackupReminder();
  const services = useServices();
  const { exporting, run } = useExportBackup();
  const headingId = useId();
  if (!reminder) return null;

  const { daysSinceBackup: days } = reminder;
  const detail =
    days === null
      ? 'Nie masz jeszcze kopii — dane są tylko w tej przeglądarce.'
      : `Ostatnia kopia ${String(days)} ${plural(days, 'dzień', 'dni', 'dni')} temu.`;

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-50"
    >
      <div className="flex gap-3">
        <DatabaseBackup aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-amber-600" />
        <div className="flex flex-col gap-1">
          <h2 id={headingId} className="font-semibold">
            Zrób kopię zapasową
          </h2>
          <p className="text-sm">{detail}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={exporting}
          onClick={() => void run()}
          className="min-h-11 flex-1 rounded-xl bg-emerald-600 px-3 font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
        >
          {exporting ? 'Przygotowuję…' : 'Eksportuj kopię'}
        </button>
        <button
          type="button"
          disabled={exporting}
          onClick={() => void snoozeBackupReminder(services)}
          className="min-h-11 flex-1 rounded-xl border border-amber-400 px-3 font-semibold active:bg-amber-100 dark:border-amber-700 dark:active:bg-amber-900"
        >
          Przypomnij za 3 dni
        </button>
      </div>
    </section>
  );
}
