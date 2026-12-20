import type {
  AppEnvironment,
  Clock,
  CsvParser,
  IdGenerator,
  Repositories,
  StoragePersistence,
  UnitOfWork,
} from './ports';

/** Zależności dostępne dla use case'ów i UI; składane w `src/app/container.ts`. */
export interface AppServices extends Repositories {
  readonly unitOfWork: UnitOfWork;
  readonly ids: IdGenerator;
  readonly clock: Clock;
  readonly storage: StoragePersistence;
  readonly environment: AppEnvironment;
  readonly csv: CsvParser;
}
