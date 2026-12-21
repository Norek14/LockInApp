import type { Timestamp } from './model';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Przypominamy, gdy ostatnia kopia jest starsza niż tyle dni (US-8.3). */
export const BACKUP_REMINDER_AFTER_DAYS = 7;
/** „Przypomnij później” odkłada baner o tyle dni. */
export const BACKUP_SNOOZE_DAYS = 3;

export interface BackupReminderInput {
  readonly now: Timestamp;
  readonly lastBackupAt?: Timestamp | undefined;
  readonly snoozedUntil?: Timestamp | undefined;
  /** Pusta baza (świeża instalacja) — nie ma czego kopiować. */
  readonly hasData: boolean;
}

export function needsBackupReminder({
  now,
  lastBackupAt,
  snoozedUntil,
  hasData,
}: BackupReminderInput): boolean {
  if (!hasData) return false;
  if (snoozedUntil !== undefined && now < snoozedUntil) return false;
  return lastBackupAt === undefined || now - lastBackupAt > BACKUP_REMINDER_AFTER_DAYS * DAY_MS;
}

export const snoozedUntil = (now: Timestamp): Timestamp => now + BACKUP_SNOOZE_DAYS * DAY_MS;

/** Pełne dni od ostatniej kopii. */
export const daysSince = (now: Timestamp, since: Timestamp): number =>
  Math.max(0, Math.floor((now - since) / DAY_MS));
