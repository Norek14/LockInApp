import { z } from 'zod';
import {
  BASE_UNITS,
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
]);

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
  })
  .superRefine((tables, ctx) => {
    const productIds = new Set(tables.products.map((p) => p.id));
    const recipeIds = new Set(tables.recipes.map((r) => r.id));
    const planIds = new Set(tables.weekPlans.map((p) => p.id));
    const check = (
      table: keyof typeof tables,
      rows: readonly unknown[],
      field: string,
      known: ReadonlySet<string>,
    ) => {
      rows.forEach((row, index) => {
        const value = (row as Record<string, unknown>)[field];
        if (typeof value === 'string' && !known.has(value)) {
          ctx.addIssue({
            code: 'custom',
            path: [table, index, field],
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
  }) satisfies z.ZodType<BackupTables>;
