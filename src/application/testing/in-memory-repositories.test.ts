import { createInMemoryRepositories } from './in-memory-repositories';
import { describeRepositoryContract } from './repository-contract';

describeRepositoryContract('in-memory', () =>
  Promise.resolve({ repos: createInMemoryRepositories() }),
);
