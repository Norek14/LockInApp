import Dexie, { type EntityTable } from 'dexie';
import type {
  PantryStock,
  Product,
  Recipe,
  RecipeIngredient,
  SettingKey,
  ShoppingCheck,
  StockMovement,
  WeekPlan,
  WeekPlanItem,
} from '../../domain/model';
import { schemaVersions, type SchemaVersion } from './schema';

export interface SettingRow {
  key: SettingKey;
  value: unknown;
}

export const DEFAULT_DB_NAME = 'lockin';

export class LockInDb extends Dexie {
  declare products: EntityTable<Product, 'id'>;
  declare recipes: EntityTable<Recipe, 'id'>;
  declare recipeIngredients: EntityTable<RecipeIngredient, 'id'>;
  declare pantryStock: EntityTable<PantryStock, 'productId'>;
  declare stockMovements: EntityTable<StockMovement, 'id'>;
  declare weekPlans: EntityTable<WeekPlan, 'id'>;
  declare weekPlanItems: EntityTable<WeekPlanItem, 'id'>;
  declare shoppingChecks: EntityTable<ShoppingCheck, 'id'>;
  declare settings: EntityTable<SettingRow, 'key'>;

  /** Historia schematu, z którą otwarto bazę (kopie zapasowe migrują nią starsze pliki). */
  readonly schemaHistory: readonly SchemaVersion[];

  /** `versions` nadpisywane tylko w testach migracji. */
  constructor(name = DEFAULT_DB_NAME, versions: readonly SchemaVersion[] = schemaVersions) {
    super(name);
    this.schemaHistory = versions;
    for (const { version, stores, upgrade } of versions) {
      const v = this.version(version).stores(stores);
      if (upgrade) v.upgrade(upgrade);
    }
  }
}
