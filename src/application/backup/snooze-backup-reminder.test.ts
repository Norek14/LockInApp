import { describe, expect, it } from 'vitest';
import { createTestServices } from '../testing/test-services';
import { snoozeBackupReminder } from './snooze-backup-reminder';

describe('snoozeBackupReminder', () => {
  it('zapisuje w ustawieniach termin za 3 dni', async () => {
    const services = createTestServices();
    await snoozeBackupReminder(services);
    expect(await services.settings.get('backupReminderSnoozedUntil')).toBe(
      services.clock.now() + 3 * 24 * 60 * 60 * 1000,
    );
  });
});
