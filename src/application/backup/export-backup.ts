import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { SaveFileOutcome } from '../ports';
import type { AppServices } from '../services';
import { BACKUP_FORMAT, BACKUP_MIME_TYPE, backupFileName, type BackupFile } from './backup-file';

export interface ExportBackupResult {
  readonly fileName: string;
  readonly outcome: SaveFileOutcome;
}

/**
 * Zapisuje wszystkie dane do pliku JSON (US-8.1). Datę ostatniej kopii zapamiętujemy dopiero,
 * gdy plik został zapisany — zamknięcie arkusza udostępniania nie liczy się jako kopia.
 */
export async function exportBackup(
  services: Pick<AppServices, 'backup' | 'files' | 'settings' | 'clock'>,
): Promise<Result<ExportBackupResult, DomainError>> {
  const exportedAt = services.clock.now();
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    schemaVersion: services.backup.schemaVersion,
    exportedAt,
    tables: await services.backup.readAll(),
  };
  const fileName = backupFileName(exportedAt);

  let outcome: SaveFileOutcome;
  try {
    outcome = await services.files.save({
      name: fileName,
      mimeType: BACKUP_MIME_TYPE,
      content: JSON.stringify(file, null, 1),
    });
  } catch {
    return err({ code: 'BACKUP_SAVE_FAILED', message: 'Nie udało się zapisać pliku kopii' });
  }

  if (outcome === 'saved') await services.settings.set('lastBackupAt', exportedAt);
  return ok({ fileName, outcome });
}
