import { snoozedUntil } from '../../domain/backup-reminder';
import type { AppServices } from '../services';

/** „Przypomnij za 3 dni” na banerze kopii (US-8.3). */
export async function snoozeBackupReminder(
  services: Pick<AppServices, 'settings' | 'clock'>,
): Promise<void> {
  await services.settings.set('backupReminderSnoozedUntil', snoozedUntil(services.clock.now()));
}
