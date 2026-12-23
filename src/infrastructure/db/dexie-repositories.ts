import type { Repositories, UnitOfWork } from '../../application/ports';
import type { SettingKey, Settings } from '../../domain/model';
import { unwrapBulkError } from './bulk-error';
import { createDexieBackupStore } from './dexie-backup-store';
import type { LockInDb } from './lockin-db';

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'pl');
const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;
const byNewestDate = (a: { date: string; id: string }, b: { date: string; id: string }) =>
  b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
const notArchived = (row: { archivedAt?: number }) => row.archivedAt === undefined;

export function createDexieRepositories(db: LockInDb): Repositories & { unitOfWork: UnitOfWork } {
  return {
    unitOfWork: {
      run: (work) => db.transaction('rw', db.tables, work),
    },

    products: {
      getById: (id) => db.products.get(id),
      getBySlug: (slug) => db.products.get({ slug }),
      list: async (options) => {
        const rows = await db.products.toArray();
        return (options?.includeArchived ? rows : rows.filter(notArchived)).sort(byName);
      },
      save: async (product) => {
        await db.products.put(product);
      },
      saveMany: (products) =>
        db
          .transaction('rw', db.products, async () => {
            await db.products.bulkPut([...products]);
          })
          .catch(unwrapBulkError),
    },

    recipes: {
      getById: (id) => db.recipes.get(id),
      getBySlug: (slug) => db.recipes.get({ slug }),
      list: async (options) => {
        const rows = await db.recipes.toArray();
        return (options?.includeArchived ? rows : rows.filter(notArchived)).sort(byName);
      },
      save: async (recipe) => {
        await db.recipes.put(recipe);
      },
      saveMany: (recipes) =>
        db
          .transaction('rw', db.recipes, async () => {
            await db.recipes.bulkPut([...recipes]);
          })
          .catch(unwrapBulkError),
      getIngredients: (recipeId) => db.recipeIngredients.where({ recipeId }).toArray(),
      listAllIngredients: () => db.recipeIngredients.toArray(),
      replaceIngredients: (recipeId, ingredients) =>
        db.transaction('rw', db.recipeIngredients, async () => {
          await db.recipeIngredients.where({ recipeId }).delete();
          for (const ingredient of ingredients) await db.recipeIngredients.add(ingredient);
        }),
      replaceIngredientsOfRecipes: (byRecipe) =>
        db
          .transaction('rw', db.recipeIngredients, async () => {
            await db.recipeIngredients
              .where('recipeId')
              .anyOf([...byRecipe.keys()])
              .delete();
            await db.recipeIngredients.bulkAdd([...byRecipe.values()].flat());
          })
          .catch(unwrapBulkError),
    },

    pantryStock: {
      get: (productId) => db.pantryStock.get(productId),
      list: () => db.pantryStock.toArray(),
      save: async (stock) => {
        await db.pantryStock.put(stock);
      },
    },

    stockMovements: {
      append: (movements) =>
        db.transaction('rw', db.stockMovements, async () => {
          // add w pętli (nie bulkAdd), żeby duplikat dawał ConstraintError i wycofywał całą partię.
          for (const movement of movements) await db.stockMovements.add(movement);
        }),
      listByProduct: (productId) => db.stockMovements.where({ productId }).sortBy('createdAt'),
      listByBatch: (batchId) => db.stockMovements.where({ batchId }).sortBy('createdAt'),
    },

    weekPlans: {
      getById: (id) => db.weekPlans.get(id),
      getByWeekStart: (weekStart) => db.weekPlans.get({ weekStart }),
      listAfter: (weekStart) =>
        db.weekPlans.where('weekStart').above(weekStart).sortBy('weekStart'),
      save: async (plan) => {
        await db.weekPlans.put(plan);
      },
      listItems: (weekPlanId) => db.weekPlanItems.where({ weekPlanId }).toArray(),
      getItem: (id) => db.weekPlanItems.get(id),
      saveItem: async (item) => {
        await db.weekPlanItems.put(item);
      },
      deleteItem: (id) => db.weekPlanItems.delete(id),
    },

    shoppingChecks: {
      listByPlan: (weekPlanId) => db.shoppingChecks.where({ weekPlanId }).toArray(),
      save: async (check) => {
        await db.shoppingChecks.put(check);
      },
      delete: (id) => db.shoppingChecks.delete(id),
    },

    settings: {
      get: async <K extends SettingKey>(key: K) =>
        (await db.settings.get(key))?.value as Settings[K] | undefined,
      set: async (key, value) => {
        await db.settings.put({ key, value });
      },
    },

    exercises: {
      getById: (id) => db.exercises.get(id),
      getBySlug: (slug) => db.exercises.get({ slug }),
      list: async (options) => {
        const rows = await db.exercises.toArray();
        return (options?.includeArchived ? rows : rows.filter(notArchived)).sort(byName);
      },
      save: async (exercise) => {
        await db.exercises.put(exercise);
      },
    },

    workoutTemplates: {
      getById: (id) => db.workoutTemplates.get(id),
      list: async (options) => {
        const rows = await db.workoutTemplates.toArray();
        return (options?.includeArchived ? rows : rows.filter(notArchived)).sort(byPosition);
      },
      save: async (template) => {
        await db.workoutTemplates.put(template);
      },
    },

    activities: {
      getById: (id) => db.activities.get(id),
      list: async () => (await db.activities.toArray()).sort(byNewestDate),
      save: async (activity) => {
        await db.activities.put(activity);
      },
      delete: (id) => db.activities.delete(id),
    },

    workouts: {
      getById: (id) => db.workouts.get(id),
      getActive: () =>
        db.workouts
          .orderBy('startedAt')
          .reverse()
          .filter((w) => w.finishedAt === undefined)
          .first(),
      list: () => db.workouts.orderBy('startedAt').reverse().toArray(),
      save: async (workout) => {
        await db.workouts.put(workout);
      },
      delete: (id) => db.workouts.delete(id),
      listSets: (workoutId) => db.workoutSets.where({ workoutId }).sortBy('createdAt'),
      listSetsByExercise: (exerciseId) => db.workoutSets.where({ exerciseId }).sortBy('createdAt'),
      saveSet: async (set) => {
        await db.workoutSets.put(set);
      },
      deleteSet: (id) => db.workoutSets.delete(id),
    },

    backup: createDexieBackupStore(db),
  };
}
