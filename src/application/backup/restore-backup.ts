import type { z } from 'zod';
import type { Timestamp } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import type { BackupTables } from '../ports';
import type { AppServices } from '../services';
import { BACKUP_FORMAT } from './backup-file';
import { backupEnvelopeSchema, backupTablesSchema } from './backup-schema';

/** Plik kopii po walidacji i migracji — gotowy do przywrócenia. */
export interface ValidBackup {
  readonly exportedAt: Timestamp;
  /** Wersja schematu, w której zrobiono kopię (przed migracją). */
  readonly schemaVersion: number;
  readonly tables: BackupTables;
}

const NOT_A_BACKUP: DomainError = {
  code: 'BACKUP_NOT_A_BACKUP',
  message: 'To nie jest plik kopii LockIn',
};

const corrupted = (detail?: string): DomainError => ({
  code: 'BACKUP_CORRUPTED',
  message: `Plik kopii jest uszkodzony${detail === undefined ? '' : ` (${detail})`}`,
});

/** `products, wiersz 3, kcal` — jak komunikaty importu z arkusza. */
function describeIssue(issue: z.core.$ZodIssue): string {
  const [table, row, ...field] = issue.path;
  const parts = [String(table)];
  if (typeof row === 'number') parts.push(`wiersz ${String(row + 1)}`);
  if (field.length > 0) parts.push(field.map(String).join('.'));
  const where = parts.join(', ');
  return issue.code === 'custom' ? `${where}: ${issue.message}` : where;
}

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/**
 * Czyta i sprawdza plik kopii (US-8.2), niczego nie zapisując: format, wersja schematu,
 * migracja starszej kopii do bieżącej wersji, kształt wszystkich tabel i spójność odwołań.
 */
export async function readBackup(
  services: Pick<AppServices, 'backup'>,
  text: string,
): Promise<Result<ValidBackup, DomainError>> {
  const json = parseJson(text);
  if (typeof json !== 'object' || json === null || !('format' in json)) return err(NOT_A_BACKUP);
  if (json.format !== BACKUP_FORMAT) return err(NOT_A_BACKUP);

  const envelope = backupEnvelopeSchema.safeParse(json);
  if (!envelope.success) return err(corrupted());
  const { schemaVersion, exportedAt, tables: raw } = envelope.data;

  const current = services.backup.schemaVersion;
  if (schemaVersion > current) {
    return err({
      code: 'BACKUP_TOO_NEW',
      message: 'Kopia pochodzi z nowszej wersji aplikacji — najpierw zaktualizuj aplikację',
    });
  }

  let migrated: unknown;
  try {
    migrated = await services.backup.migrate(schemaVersion, raw);
  } catch {
    return err(corrupted('nie da się odtworzyć danych'));
  }

  const tables = backupTablesSchema.safeParse(migrated);
  if (!tables.success) {
    const [first] = tables.error.issues;
    return err(corrupted(first && describeIssue(first)));
  }
  return ok({ exportedAt, schemaVersion, tables: tables.data });
}

/**
 * Zastępuje wszystkie dane zawartością kopii — w jednej transakcji, więc błąd zapisu
 * zostawia bieżące dane nietknięte. Przywrócone dane mają kopię z chwili eksportu.
 */
export async function restoreBackup(
  services: Pick<AppServices, 'backup'>,
  backup: ValidBackup,
): Promise<Result<void, DomainError>> {
  const settings = [
    ...backup.tables.settings.filter((s) => s.key !== 'lastBackupAt'),
    { key: 'lastBackupAt' as const, value: backup.exportedAt },
  ];
  try {
    await services.backup.replaceAll({ ...backup.tables, settings });
  } catch {
    return err({
      code: 'BACKUP_RESTORE_FAILED',
      message: 'Nie udało się przywrócić kopii — dane bez zmian',
    });
  }
  return ok(undefined);
}
