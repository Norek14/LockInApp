import type {
  AppEnvironment,
  Clock,
  CsvParser,
  FileSaver,
  IdGenerator,
  Repositories,
  ScreenWakeLock,
  StoragePersistence,
  TextSharer,
  UnitOfWork,
} from './ports';

/** Zależności dostępne dla use case'ów i UI; składane w `src/app/container.ts`. */
export interface AppServices extends Repositories {
  readonly unitOfWork: UnitOfWork;
  readonly ids: IdGenerator;
  readonly clock: Clock;
  readonly storage: StoragePersistence;
  readonly environment: AppEnvironment;
  readonly wakeLock: ScreenWakeLock;
  readonly csv: CsvParser;
  readonly files: FileSaver;
  readonly share: TextSharer;
}
