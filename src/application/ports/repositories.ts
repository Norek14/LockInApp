import type {
  Activity,
  Exercise,
  Id,
  IsoDate,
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
import type { BackupStore } from './backup';

/**
 * Repozytoria zwracają kopie encji; `save` to upsert po kluczu głównym.
 * Naruszenie unikalnego indeksu (np. `slug`) odrzuca promise błędem o nazwie `ConstraintError`.
 */

export interface ListOptions {
  readonly includeArchived?: boolean;
}

export interface ProductRepository {
  getById(id: Id): Promise<Product | undefined>;
  getBySlug(slug: string): Promise<Product | undefined>;
  /** Domyślnie bez zarchiwizowanych; posortowane po nazwie. */
  list(options?: ListOptions): Promise<Product[]>;
  save(product: Product): Promise<void>;
  /** Upsert wielu rekordów atomowo (wszystkie albo żaden). */
  saveMany(products: readonly Product[]): Promise<void>;
}

export interface RecipeRepository {
  getById(id: Id): Promise<Recipe | undefined>;
  getBySlug(slug: string): Promise<Recipe | undefined>;
  /** Domyślnie bez zarchiwizowanych; posortowane po nazwie. */
  list(options?: ListOptions): Promise<Recipe[]>;
  save(recipe: Recipe): Promise<void>;
  /** Upsert wielu rekordów atomowo (wszystkie albo żaden). */
  saveMany(recipes: readonly Recipe[]): Promise<void>;
  getIngredients(recipeId: Id): Promise<RecipeIngredient[]>;
  /** Składniki wszystkich przepisów (jedno zapytanie dla listy przepisów). */
  listAllIngredients(): Promise<RecipeIngredient[]>;
  /** Zastępuje cały skład przepisu. */
  replaceIngredients(recipeId: Id, ingredients: readonly RecipeIngredient[]): Promise<void>;
  /** Zastępuje skład wielu przepisów naraz, atomowo. */
  replaceIngredientsOfRecipes(
    byRecipe: ReadonlyMap<Id, readonly RecipeIngredient[]>,
  ): Promise<void>;
}

export interface PantryStockRepository {
  get(productId: Id): Promise<PantryStock | undefined>;
  list(): Promise<PantryStock[]>;
  save(stock: PantryStock): Promise<void>;
}

/** Księga ruchów — celowo bez update/delete (append-only). */
export interface StockMovementRepository {
  append(movements: readonly StockMovement[]): Promise<void>;
  /** Posortowane rosnąco po `createdAt`. */
  listByProduct(productId: Id): Promise<StockMovement[]>;
  listByBatch(batchId: Id): Promise<StockMovement[]>;
}

export interface WeekPlanRepository {
  getById(id: Id): Promise<WeekPlan | undefined>;
  getByWeekStart(weekStart: IsoDate): Promise<WeekPlan | undefined>;
  /** Plany tygodni późniejszych niż `weekStart`, rosnąco. */
  listAfter(weekStart: IsoDate): Promise<WeekPlan[]>;
  save(plan: WeekPlan): Promise<void>;
  listItems(weekPlanId: Id): Promise<WeekPlanItem[]>;
  getItem(id: Id): Promise<WeekPlanItem | undefined>;
  saveItem(item: WeekPlanItem): Promise<void>;
  deleteItem(id: Id): Promise<void>;
}

export interface ShoppingCheckRepository {
  listByPlan(weekPlanId: Id): Promise<ShoppingCheck[]>;
  save(check: ShoppingCheck): Promise<void>;
  /** Tylko dla ręcznych pozycji bez zakupu (US-7.3) — odhaczenia z ruchami zostają. */
  delete(id: Id): Promise<void>;
}

export interface SettingsRepository {
  get<K extends SettingKey>(key: K): Promise<Settings[K] | undefined>;
  set<K extends SettingKey>(key: K, value: Settings[K]): Promise<void>;
}

export interface ExerciseRepository {
  getById(id: Id): Promise<Exercise | undefined>;
  getBySlug(slug: string): Promise<Exercise | undefined>;
  /** Domyślnie bez zarchiwizowanych; posortowane po nazwie. */
  list(options?: ListOptions): Promise<Exercise[]>;
  save(exercise: Exercise): Promise<void>;
}

export interface WorkoutTemplateRepository {
  getById(id: Id): Promise<WorkoutTemplate | undefined>;
  /** Domyślnie bez zarchiwizowanych; posortowane po `position`. */
  list(options?: ListOptions): Promise<WorkoutTemplate[]>;
  save(template: WorkoutTemplate): Promise<void>;
}

export interface WorkoutRepository {
  getById(id: Id): Promise<Workout | undefined>;
  /** Trening w toku (bez `finishedAt`). */
  getActive(): Promise<Workout | undefined>;
  /** Od najnowszego. */
  list(): Promise<Workout[]>;
  save(workout: Workout): Promise<void>;
  /** Usuwa sam trening; jego serie usuwa use case. */
  delete(id: Id): Promise<void>;
  /** Serie w kolejności zapisu. */
  listSets(workoutId: Id): Promise<WorkoutSet[]>;
  listSetsByExercise(exerciseId: Id): Promise<WorkoutSet[]>;
  saveSet(set: WorkoutSet): Promise<void>;
  deleteSet(id: Id): Promise<void>;
}

export interface ActivityRepository {
  getById(id: Id): Promise<Activity | undefined>;
  /** Od najnowszej daty; w tym samym dniu od ostatnio dodanej. */
  list(): Promise<Activity[]>;
  save(activity: Activity): Promise<void>;
  delete(id: Id): Promise<void>;
}

export interface Repositories {
  readonly products: ProductRepository;
  readonly recipes: RecipeRepository;
  readonly pantryStock: PantryStockRepository;
  readonly stockMovements: StockMovementRepository;
  readonly weekPlans: WeekPlanRepository;
  readonly shoppingChecks: ShoppingCheckRepository;
  readonly settings: SettingsRepository;
  readonly exercises: ExerciseRepository;
  readonly workoutTemplates: WorkoutTemplateRepository;
  readonly workouts: WorkoutRepository;
  readonly activities: ActivityRepository;
  readonly backup: BackupStore;
}
