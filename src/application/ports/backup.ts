import type {
  Activity,
  Exercise,
  PantryStock,
  Product,
  Recipe,
  RecipeIngredient,
  SettingKey,
  Settings,
  ShoppingCheck,
  StockMovement,
  WeekPlan,
  WeekPlanItem,
  Workout,
  WorkoutSet,
  WorkoutTemplate,
} from '../../domain/model';

/** Wpis tabeli ustawień: para klucz → wartość zgodna z typem klucza. */
export type SettingEntry = {
  [K in SettingKey]: { readonly key: K; readonly value: Settings[K] };
}[SettingKey];

/** Pełna zawartość bazy — wszystkie tabele, w kształcie bieżącej wersji schematu. */
export interface BackupTables {
  readonly products: readonly Product[];
  readonly recipes: readonly Recipe[];
  readonly recipeIngredients: readonly RecipeIngredient[];
  readonly pantryStock: readonly PantryStock[];
  readonly stockMovements: readonly StockMovement[];
  readonly weekPlans: readonly WeekPlan[];
  readonly weekPlanItems: readonly WeekPlanItem[];
  readonly shoppingChecks: readonly ShoppingCheck[];
  readonly settings: readonly SettingEntry[];
  readonly exercises: readonly Exercise[];
  readonly workoutTemplates: readonly WorkoutTemplate[];
  readonly workouts: readonly Workout[];
  readonly workoutSets: readonly WorkoutSet[];
  readonly activities: readonly Activity[];
}

export type BackupTableName = keyof BackupTables;

/** Surowe tabele z pliku kopii (przed walidacją, w kształcie wersji, z której pochodzą). */
export type RawBackupTables = Readonly<Record<string, readonly unknown[]>>;

/** Zrzut i odtworzenie całej bazy (kopie zapasowe, US-8.1/8.2). */
export interface BackupStore {
  /** Bieżąca wersja schematu bazy — zapisywana w pliku kopii. */
  readonly schemaVersion: number;
  /** Spójny zrzut wszystkich tabel (jedna transakcja odczytu). */
  readAll(): Promise<BackupTables>;
  /**
   * Doprowadza dane z kopii zrobionej w starszej wersji schematu do bieżącej — tymi samymi
   * migracjami, którymi aktualizuje się baza. Dla bieżącej wersji zwraca dane bez zmian.
   * Odrzuca promise, gdy danych nie da się zapisać w starym schemacie (np. duplikat klucza).
   */
  migrate(schemaVersion: number, tables: RawBackupTables): Promise<RawBackupTables>;
  /** Zastępuje całą zawartość bazy, atomowo: wszystko albo nic. */
  replaceAll(tables: BackupTables): Promise<void>;
}
