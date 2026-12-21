import type { AppServices } from '../application/services';
import {
  browserEnvironment,
  browserFileSaver,
  browserTextSharer,
  browserStoragePersistence,
  browserWakeLock,
} from '../infrastructure/browser';
import { papaCsvParser } from '../infrastructure/csv/papa-csv-parser';
import { createDexieRepositories } from '../infrastructure/db/dexie-repositories';
import { LockInDb } from '../infrastructure/db/lockin-db';
import { systemClock, uuidV7Generator } from '../infrastructure/system';

/** Kompozycja zależności — jedyne miejsce, które wie o Dexie i API przeglądarki. */
export function createServices(db: LockInDb = new LockInDb()): AppServices {
  return {
    ...createDexieRepositories(db),
    ids: uuidV7Generator,
    clock: systemClock,
    storage: browserStoragePersistence,
    environment: browserEnvironment,
    wakeLock: browserWakeLock,
    csv: papaCsvParser,
    files: browserFileSaver,
    share: browserTextSharer,
  };
}
