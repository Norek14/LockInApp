import 'fake-indexeddb/auto';
import { describeRepositoryContract } from '../../application/testing/repository-contract';
import { createDexieRepositories } from './dexie-repositories';
import { LockInDb } from './lockin-db';

let n = 0;

describeRepositoryContract('Dexie (fake-indexeddb)', () => {
  const db = new LockInDb(`lockin-test-${String(++n)}`);
  return Promise.resolve({
    repos: createDexieRepositories(db),
    teardown: () => db.delete(),
  });
});
