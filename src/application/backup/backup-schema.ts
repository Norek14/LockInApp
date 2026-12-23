import { z } from 'zod';
import {
  ACTIVITY_KINDS,
  APP_MODES,
  BASE_UNITS,
  MOVEMENT_PATTERNS,
  MUSCLES,
  PRODUCT_CATEGORIES,
  RECIPE_CATEGORIES,
  RECIPE_TASTES,
} from '../../domain/model';
import { isIsoDate } from '../../domain/week';
import type { BackupTables } from '../ports';
import { BACKUP_FORMAT } from './backup-file';

/**
 * Walidacja pliku kopii (US-8.2). Najpierw „koperta” (format, wersja schematu), potem — po
 * migracji do bieżącej wersji — każda tabela w kształcie encji domeny i spójność odwołań.
 * Nic nie trafia do bazy, zanim cały plik nie przejdzie walidacji.
 */

export const backupEnvelopeSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  schemaVersion: z.int().min(1),
  exportedAt: z.int().nonnegative(),
  tables: z.record(z.string(), z.array(z.unknown())),
});

const id = z.string().min(1);
const timestamp = z.int().nonnegative();
const amount = z.number().nonnegative();

const product = z.object({
  id,
  slug: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(PRODUCT_CATEGORIES),
  baseUnit: z.enum(BASE_UNITS),
  gramsPerPiece: z.number().positive().exactOptional(),
  kcal: amount,
  protein: amount,
  carbs: amount,
  fat: amount,
  packageSize: z.int().positive(),
  packageLabel: z.string().exactOptional(),
  isStaple: z.boolean(),
  archivedAt: timestamp.exactOptional(),
});

const recipe = z.object({
  id,
  slug: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(RECIPE_CATEGORIES),
  taste: z.enum(RECIPE_TASTES),
  prepMinutes: z.int().nonnegative(),
  fridgeDays: z.int().positive().exactOptional(),
  freezable: z.boolean(),
  equipment: z.array(z.string()),
  instructions: z.string(),
  archivedAt: timestamp.exactOptional(),
  updatedAt: timestamp,
});

const recipeIngredient = z.object({
  id,
  recipeId: id,
  productId: id,
  quantity: z.int().positive(),
});

const pantryStock = z.object({
  productId: id,
  quantity: z.int().nonnegative(),
  lowFlag: z.boolean(),
  updatedAt: timestamp,
});

const stockMovement = z.object({
  id,
  productId: id,
  delta: z.int(),
  reason: z.enum(['PURCHASE', 'COOK', 'EAT', 'ADJUST', 'IMPORT']),
  refId: id.exactOptional(),
  batchId: id,
  createdAt: timestamp,
});

const weekPlan = z.object({
  id,
  weekStart: z.string().refine(isIsoDate),
  updatedAt: timestamp,
});

const weekPlanItem = z.object({
  id,
  weekPlanId: id,
  recipeId: id,
  portions: z.int().nonnegative(),
  portionsDone: z.int().nonnegative(),
});

const shoppingCheck = z.object({
  id,
  weekPlanId: id,
  productId: id,
  packages: z.int().nonnegative(),
  packagesEdited: z.literal(true).exactOptional(),
  manual: z.literal(true).exactOptional(),
  checkedAt: timestamp.exactOptional(),
});

const setting = z.discriminatedUnion('key', [
  z.object({
    key: z.literal('macroTargets'),
    value: z.object({ kcal: amount, protein: amount, carbs: amount, fat: amount }),
  }),
  z.object({ key: z.literal('mealsPerDay'), value: z.int().positive() }),
  z.object({ key: z.literal('lastBackupAt'), value: timestamp }),
  z.object({ key: z.literal('backupReminderSnoozedUntil'), value: timestamp }),
  z.object({ key: z.literal('lastStockCheckAt'), value: timestamp }),
  z.object({ key: z.literal('importVersion'), value: z.string() }),
  z.object({ key: z.literal('appMode'), value: z.enum(APP_MODES) }),
]);

const exercise = z.object({
  id,
  slug: z.string().min(1),
  name: z.string().min(1),
  muscle: z.enum(MUSCLES),
  pattern: z.enum(MOVEMENT_PATTERNS),
  weightStep: z.int().positive(),
  holdWeight: z.literal(true).exactOptional(),
  note: z.string().exactOptional(),
  archivedAt: timestamp.exactOptional(),
});

const exerciseTarget = z.object({
  sets: z.int().positive(),
  repMin: z.int().positive(),
  repMax: z.int().positive(),
});

const workoutTemplate = z.object({
  id,
  name: z.string().min(1),
  position: z.int().nonnegative(),
  exercises: z.array(z.object({ id, exerciseId: id, target: exerciseTarget })),
  archivedAt: timestamp.exactOptional(),
});

const workout = z.object({
  id,
  templateId: id.exactOptional(),
  name: z.string().min(1),
  startedAt: timestamp,
  finishedAt: timestamp.exactOptional(),
  entries: z.array(
    z.object({
      id,
      exerciseId: id,
      replacesExerciseId: id.exactOptional(),
      target: exerciseTarget.exactOptional(),
    }),
  ),
});

const workoutSet = z.object({
  id,
  workoutId: id,
  entryId: id,
  exerciseId: id,
  weight: z.int().nonnegative(),
  reps: z.int().positive(),
  createdAt: timestamp,
});

const activity = z.object({
  id,
  kind: z.enum(ACTIVITY_KINDS),
  date: z.string().refine(isIsoDate),
  minutes: z.int().positive(),
  note: z.string().exactOptional(),
});

/** Tabele w kształcie bieżącej wersji schematu; brak tabeli w pliku = pusta tabela. */
export const backupTablesSchema = z
  .object({
    products: z.array(product).default([]),
    recipes: z.array(recipe).default([]),
    recipeIngredients: z.array(recipeIngredient).default([]),
    pantryStock: z.array(pantryStock).default([]),
    stockMovements: z.array(stockMovement).default([]),
    weekPlans: z.array(weekPlan).default([]),
    weekPlanItems: z.array(weekPlanItem).default([]),
    shoppingChecks: z.array(shoppingCheck).default([]),
    settings: z.array(setting).default([]),
    exercises: z.array(exercise).default([]),
    workoutTemplates: z.array(workoutTemplate).default([]),
    workouts: z.array(workout).default([]),
    workoutSets: z.array(workoutSet).default([]),
    activities: z.array(activity).default([]),
  })
  .superRefine((tables, ctx) => {
    const productIds = new Set(tables.products.map((p) => p.id));
    const recipeIds = new Set(tables.recipes.map((r) => r.id));
    const planIds = new Set(tables.weekPlans.map((p) => p.id));
    const exerciseIds = new Set(tables.exercises.map((e) => e.id));
    const check = (
      table: keyof typeof tables,
      rows: readonly unknown[],
      field: string,
      known: ReadonlySet<string>,
      /** Położenie wierszy zagnieżdżonych w rekordzie, np. `[3, 'entries']`. */
      parent: readonly (string | number)[] = [],
    ) => {
      rows.forEach((row, index) => {
        const value = (row as Record<string, unknown>)[field];
        if (typeof value === 'string' && !known.has(value)) {
          ctx.addIssue({
            code: 'custom',
            path: [table, ...parent, index, field],
            message: 'odwołanie do nieistniejącego rekordu',
          });
        }
      });
    };
    check('recipeIngredients', tables.recipeIngredients, 'recipeId', recipeIds);
    check('recipeIngredients', tables.recipeIngredients, 'productId', productIds);
    check('pantryStock', tables.pantryStock, 'productId', productIds);
    check('stockMovements', tables.stockMovements, 'productId', productIds);
    check('weekPlanItems', tables.weekPlanItems, 'weekPlanId', planIds);
    check('weekPlanItems', tables.weekPlanItems, 'recipeId', recipeIds);
    check('shoppingChecks', tables.shoppingChecks, 'weekPlanId', planIds);
    check('shoppingChecks', tables.shoppingChecks, 'productId', productIds);
    tables.workoutTemplates.forEach((t, i) => {
      check('workoutTemplates', t.exercises, 'exerciseId', exerciseIds, [i, 'exercises']);
    });
    check(
      'workouts',
      tables.workouts,
      'templateId',
      new Set(tables.workoutTemplates.map((t) => t.id)),
    );
    tables.workouts.forEach((w, i) => {
      check('workouts', w.entries, 'exerciseId', exerciseIds, [i, 'entries']);
      check('workouts', w.entries, 'replacesExerciseId', exerciseIds, [i, 'entries']);
    });
    check(
      'workoutSets',
      tables.workoutSets,
      'workoutId',
      new Set(tables.workouts.map((w) => w.id)),
    );
    check('workoutSets', tables.workoutSets, 'exerciseId', exerciseIds);
    check(
      'workoutSets',
      tables.workoutSets,
      'entryId',
      new Set(tables.workouts.flatMap((w) => w.entries.map((e) => e.id))),
    );
  }) satisfies z.ZodType<BackupTables>;
