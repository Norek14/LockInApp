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
import type { BackupTableName, Repositories, SettingEntry, UnitOfWork } from '../ports';
import { InMemoryTable } from './in-memory-table';

/**
 * Odpowiada bieżącej wersji schematu Dexie. Repozytoria w pamięci nie mają migracji: wersja 2
 * tylko dodaje tabele, a brakujące uzupełnia walidacja kopii.
 */
const IN_MEMORY_SCHEMA_VERSION = 3;

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'pl');
const byCreatedAt = (a: { createdAt: number }, b: { createdAt: number }) =>
  a.createdAt - b.createdAt;
const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;
const byNewest = (a: Workout, b: Workout) => b.startedAt - a.startedAt;
const byNewestDate = (a: { date: string; id: string }, b: { date: string; id: string }) =>
  b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
const notArchived = (row: { archivedAt?: number }) => row.archivedAt === undefined;

/** Synchroniczny zapis opakowany w promise (jak asynchroniczne API Dexie). */
const write = (mutation: () => void): Promise<void> => {
  try {
    mutation();
    return Promise.resolve();
  } catch (error) {
    return Promise.reject(error as Error);
  }
};

interface SettingRow {
  key: SettingKey;
  value: unknown;
}

/** Repozytoria w pamięci do testów use case'ów — semantyka zgodna z implementacją Dexie. */
export function createInMemoryRepositories(): Repositories & { unitOfWork: UnitOfWork } {
  const t = {
    products: new InMemoryTable<Product>((p) => p.id, [(p) => p.slug]),
    recipes: new InMemoryTable<Recipe>((r) => r.id, [(r) => r.slug]),
    recipeIngredients: new InMemoryTable<RecipeIngredient>(
      (i) => i.id,
      [(i) => `${i.recipeId}|${i.productId}`],
    ),
    pantryStock: new InMemoryTable<PantryStock>((s) => s.productId),
    stockMovements: new InMemoryTable<StockMovement>((m) => m.id),
    weekPlans: new InMemoryTable<WeekPlan>((p) => p.id, [(p) => p.weekStart]),
    weekPlanItems: new InMemoryTable<WeekPlanItem>(
      (i) => i.id,
      [(i) => `${i.weekPlanId}|${i.recipeId}`],
    ),
    shoppingChecks: new InMemoryTable<ShoppingCheck>(
      (c) => c.id,
      [(c) => `${c.weekPlanId}|${c.productId}`],
    ),
    settings: new InMemoryTable<SettingRow>((s) => s.key),
    exercises: new InMemoryTable<Exercise>((e) => e.id, [(e) => e.slug]),
    workoutTemplates: new InMemoryTable<WorkoutTemplate>((w) => w.id),
    workouts: new InMemoryTable<Workout>((w) => w.id),
    workoutSets: new InMemoryTable<WorkoutSet>((s) => s.id),
    activities: new InMemoryTable<Activity>((a) => a.id),
  };
  const tables = Object.values(t) as InMemoryTable<unknown>[];
  let depth = 0;

  return {
    unitOfWork: {
      async run(work) {
        if (depth > 0) return work();
        const snapshots = tables.map((table) => table.snapshot());
        depth++;
        try {
          return await work();
        } catch (error) {
          tables.forEach((table, i) => {
            const snapshot = snapshots[i];
            if (snapshot) table.restore(snapshot);
          });
          throw error;
        } finally {
          depth--;
        }
      },
    },

    products: {
      getById: (id) => Promise.resolve(t.products.get(id)),
      getBySlug: (slug) => Promise.resolve(t.products.find((p) => p.slug === slug)),
      list: (options) =>
        Promise.resolve(
          t.products.filter(options?.includeArchived ? undefined : notArchived).sort(byName),
        ),
      save: (product) => write(() => t.products.put(product)),
      saveMany: (products) =>
        write(() => {
          t.products.atomically(() => {
            for (const product of products) t.products.put(product);
          });
        }),
    },

    recipes: {
      getById: (id) => Promise.resolve(t.recipes.get(id)),
      getBySlug: (slug) => Promise.resolve(t.recipes.find((r) => r.slug === slug)),
      list: (options) =>
        Promise.resolve(
          t.recipes.filter(options?.includeArchived ? undefined : notArchived).sort(byName),
        ),
      save: (recipe) => write(() => t.recipes.put(recipe)),
      saveMany: (recipes) =>
        write(() => {
          t.recipes.atomically(() => {
            for (const recipe of recipes) t.recipes.put(recipe);
          });
        }),
      getIngredients: (recipeId) =>
        Promise.resolve(t.recipeIngredients.filter((i) => i.recipeId === recipeId)),
      listAllIngredients: () => Promise.resolve(t.recipeIngredients.filter()),
      replaceIngredients: (recipeId, ingredients) =>
        write(() => {
          t.recipeIngredients.atomically(() => {
            for (const old of t.recipeIngredients.filter((i) => i.recipeId === recipeId)) {
              t.recipeIngredients.delete(old.id);
            }
            for (const ingredient of ingredients) t.recipeIngredients.add(ingredient);
          });
        }),
      replaceIngredientsOfRecipes: (byRecipe) =>
        write(() => {
          t.recipeIngredients.atomically(() => {
            for (const old of t.recipeIngredients.filter((i) => byRecipe.has(i.recipeId))) {
              t.recipeIngredients.delete(old.id);
            }
            for (const ingredients of byRecipe.values()) {
              for (const ingredient of ingredients) t.recipeIngredients.add(ingredient);
            }
          });
        }),
    },

    pantryStock: {
      get: (productId) => Promise.resolve(t.pantryStock.get(productId)),
      list: () => Promise.resolve(t.pantryStock.filter()),
      save: (stock) => write(() => t.pantryStock.put(stock)),
    },

    stockMovements: {
      append: (movements) =>
        write(() => {
          t.stockMovements.atomically(() => {
            for (const movement of movements) t.stockMovements.add(movement);
          });
        }),
      listByProduct: (productId) =>
        Promise.resolve(
          t.stockMovements.filter((m) => m.productId === productId).sort(byCreatedAt),
        ),
      listByBatch: (batchId) =>
        Promise.resolve(t.stockMovements.filter((m) => m.batchId === batchId).sort(byCreatedAt)),
    },

    weekPlans: {
      getById: (id) => Promise.resolve(t.weekPlans.get(id)),
      getByWeekStart: (weekStart) =>
        Promise.resolve(t.weekPlans.find((p) => p.weekStart === weekStart)),
      listAfter: (weekStart) =>
        Promise.resolve(
          t.weekPlans
            .filter((p) => p.weekStart > weekStart)
            .sort((a, b) => a.weekStart.localeCompare(b.weekStart)),
        ),
      save: (plan) => write(() => t.weekPlans.put(plan)),
      listItems: (weekPlanId) =>
        Promise.resolve(t.weekPlanItems.filter((i) => i.weekPlanId === weekPlanId)),
      getItem: (id) => Promise.resolve(t.weekPlanItems.get(id)),
      saveItem: (item) => write(() => t.weekPlanItems.put(item)),
      deleteItem: (id) => write(() => t.weekPlanItems.delete(id)),
    },

    shoppingChecks: {
      listByPlan: (weekPlanId) =>
        Promise.resolve(t.shoppingChecks.filter((c) => c.weekPlanId === weekPlanId)),
      save: (check) => write(() => t.shoppingChecks.put(check)),
      delete: (id) => write(() => t.shoppingChecks.delete(id)),
    },

    settings: {
      get: <K extends SettingKey>(key: K) =>
        Promise.resolve(t.settings.get(key)?.value as Settings[K] | undefined),
      set: (key, value) => write(() => t.settings.put({ key, value })),
    },

    exercises: {
      getById: (id) => Promise.resolve(t.exercises.get(id)),
      getBySlug: (slug) => Promise.resolve(t.exercises.find((e) => e.slug === slug)),
      list: (options) =>
        Promise.resolve(
          t.exercises.filter(options?.includeArchived ? undefined : notArchived).sort(byName),
        ),
      save: (exercise) => write(() => t.exercises.put(exercise)),
    },

    workoutTemplates: {
      getById: (id) => Promise.resolve(t.workoutTemplates.get(id)),
      list: (options) =>
        Promise.resolve(
          t.workoutTemplates
            .filter(options?.includeArchived ? undefined : notArchived)
            .sort(byPosition),
        ),
      save: (template) => write(() => t.workoutTemplates.put(template)),
    },

    activities: {
      getById: (id) => Promise.resolve(t.activities.get(id)),
      list: () => Promise.resolve(t.activities.filter().sort(byNewestDate)),
      save: (activity) => write(() => t.activities.put(activity)),
      delete: (id) => write(() => t.activities.delete(id)),
    },

    workouts: {
      getById: (id) => Promise.resolve(t.workouts.get(id)),
      getActive: () =>
        Promise.resolve(t.workouts.filter((w) => w.finishedAt === undefined).sort(byNewest)[0]),
      list: () => Promise.resolve(t.workouts.filter().sort(byNewest)),
      save: (workout) => write(() => t.workouts.put(workout)),
      delete: (id) => write(() => t.workouts.delete(id)),
      listSets: (workoutId) =>
        Promise.resolve(t.workoutSets.filter((s) => s.workoutId === workoutId).sort(byCreatedAt)),
      listSetsByExercise: (exerciseId) =>
        Promise.resolve(t.workoutSets.filter((s) => s.exerciseId === exerciseId).sort(byCreatedAt)),
      saveSet: (set) => write(() => t.workoutSets.put(set)),
      deleteSet: (id) => write(() => t.workoutSets.delete(id)),
    },

    backup: {
      schemaVersion: IN_MEMORY_SCHEMA_VERSION,
      readAll: () =>
        Promise.resolve({
          products: t.products.filter(),
          recipes: t.recipes.filter(),
          recipeIngredients: t.recipeIngredients.filter(),
          pantryStock: t.pantryStock.filter(),
          stockMovements: t.stockMovements.filter(),
          weekPlans: t.weekPlans.filter(),
          weekPlanItems: t.weekPlanItems.filter(),
          shoppingChecks: t.shoppingChecks.filter(),
          settings: t.settings.filter() as SettingEntry[],
          exercises: t.exercises.filter(),
          workoutTemplates: t.workoutTemplates.filter(),
          workouts: t.workouts.filter(),
          workoutSets: t.workoutSets.filter(),
          activities: t.activities.filter(),
        }),
      migrate: (schemaVersion, data) =>
        schemaVersion <= IN_MEMORY_SCHEMA_VERSION
          ? Promise.resolve(data)
          : Promise.reject(new Error(`Brak migracji z wersji ${String(schemaVersion)}`)),
      replaceAll: (data) =>
        write(() => {
          const snapshots = tables.map((table) => table.snapshot());
          try {
            for (const table of tables) table.restore(new Map());
            for (const name of Object.keys(t) as BackupTableName[]) {
              const table = t[name] as InMemoryTable<unknown>;
              for (const row of data[name]) table.add(row);
            }
          } catch (error) {
            tables.forEach((table, i) => {
              const snapshot = snapshots[i];
              if (snapshot) table.restore(snapshot);
            });
            throw error;
          }
        }),
    },
  };
}
