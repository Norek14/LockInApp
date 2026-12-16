import type { AppServices } from '../application/services';
import { createDexieRepositories } from '../infrastructure/db/dexie-repositories';
import { LockInDb } from '../infrastructure/db/lockin-db';
import { systemClock, uuidV7Generator } from '../infrastructure/system';

/** Kompozycja zależności — jedyne miejsce, które wie o Dexie. */
export function createServices(db: LockInDb = new LockInDb()): AppServices {
  return {
    ...createDexieRepositories(db),
    ids: uuidV7Generator,
    clock: systemClock,
  };
}
