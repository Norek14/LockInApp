import type { AppServices } from '../services';
import { createInMemoryRepositories } from './in-memory-repositories';
import { simpleCsvParser } from './simple-csv';

/** Pełny zestaw serwisów do testów (repozytoria in-memory, deterministyczne id i czas). */
export function createTestServices(overrides: Partial<AppServices> = {}): AppServices {
  let id = 0;
  return {
    ...createInMemoryRepositories(),
    ids: { next: () => `id-${String(++id)}` },
    clock: { now: () => 1_700_000_000_000 },
    storage: {
      status: () => Promise.resolve('persistent'),
      request: () => Promise.resolve('persistent'),
    },
    environment: { isInstalledApp: () => true },
    wakeLock: { isSupported: () => false, keepAwake: () => () => undefined },
    csv: simpleCsvParser,
    files: { save: () => Promise.resolve('saved') },
    share: { share: () => Promise.resolve('shared') },
    ...overrides,
  };
}
