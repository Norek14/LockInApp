import { useLiveQuery } from 'dexie-react-hooks';
import { daysSince, needsBackupReminder } from '../../domain/backup-reminder';
import { useServices } from '../services/services-context';

export interface BackupReminder {
  /** Dni od ostatniej kopii; `null` = jeszcze nie było kopii. */
  readonly daysSinceBackup: number | null;
}

/** Baner kopii na Planie (US-8.3): `undefined` = nie pokazuj (także podczas wczytywania). */
export function useBackupReminder(): BackupReminder | undefined {
  const { settings, products, clock } = useServices();
  return useLiveQuery(async () => {
    const now = clock.now();
    const lastBackupAt = await settings.get('lastBackupAt');
    const show = needsBackupReminder({
      now,
      lastBackupAt,
      snoozedUntil: await settings.get('backupReminderSnoozedUntil'),
      hasData: (await products.list({ includeArchived: true })).length > 0,
    });
    if (!show) return undefined;
    return { daysSinceBackup: lastBackupAt === undefined ? null : daysSince(now, lastBackupAt) };
  }, [settings, products, clock]);
}
