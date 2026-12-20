import type { AppServices } from '../application/services';
import { createTestServices } from '../application/testing/test-services';
import { createDexieRepositories } from '../infrastructure/db/dexie-repositories';
import { LockInDb } from '../infrastructure/db/lockin-db';

let counter = 0;

/**
 * Serwisy testowe z repozytoriami Dexie na fake-indexeddb (osobna baza na wywołanie).
 * Dla testów UI, w których ekran ma się odświeżyć po zapisie bez nawigacji —
 * `useLiveQuery` reaguje tylko na zmiany w Dexie, nie w repozytoriach in-memory.
 */
export function createDexieTestServices(overrides: Partial<AppServices> = {}): AppServices {
  const db = new LockInDb(`lockin-ui-test-${String(++counter)}`);
  return createTestServices({ ...createDexieRepositories(db), ...overrides });
}
