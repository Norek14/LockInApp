import type { Timestamp } from '../../domain/model';
import { calendarDate } from '../../domain/week';
import type { BackupTables } from '../ports';

/** Znacznik pliku kopii — odróżnia go od innych plików JSON. */
export const BACKUP_FORMAT = 'lockin-backup';
export const BACKUP_MIME_TYPE = 'application/json';

/** Plik kopii zapasowej (US-8.1): wszystkie tabele + wersja schematu, z której pochodzą. */
export interface BackupFile {
  readonly format: typeof BACKUP_FORMAT;
  readonly schemaVersion: number;
  readonly exportedAt: Timestamp;
  readonly tables: BackupTables;
}

/** `kuchnia-backup-RRRR-MM-DD.json` — data w strefie planu (jak tydzień w planie). */
export const backupFileName = (instant: Timestamp): string =>
  `kuchnia-backup-${calendarDate(instant)}.json`;
