import { csv } from '../testing/simple-csv';
import type { ImportFiles } from './types';

/** Mały, poprawny zestaw plików importu do testów jednostkowych. */
export const PRODUCT_HEADER = [
  'slug',
  'name',
  'category',
  'base_unit',
  'grams_per_piece',
  'kcal_per_100',
  'protein_per_100',
  'carbs_per_100',
  'fat_per_100',
  'package_size',
  'package_label',
  'is_staple',
];
export const RECIPE_HEADER = [
  'slug',
  'name',
  'category',
  'taste',
  'prep_minutes',
  'fridge_days',
  'freezable',
  'equipment',
  'instructions',
];
export const INGREDIENT_HEADER = ['recipe_slug', 'product_slug', 'quantity'];

type Row = Record<string, string | number | boolean>;

export const productRow = (overrides: Row = {}): Row => ({
  slug: 'piers-z-kurczaka',
  name: 'Pierś z kurczaka',
  category: 'meat_fish',
  base_unit: 'g',
  kcal_per_100: 98,
  protein_per_100: 21.5,
  carbs_per_100: 0,
  fat_per_100: 1.3,
  package_size: 500,
  package_label: 'tacka 500 g',
  is_staple: false,
  ...overrides,
});

export const recipeRow = (overrides: Row = {}): Row => ({
  slug: 'kurczak-z-ryzem',
  name: 'Kurczak z ryżem',
  category: 'lunch',
  taste: 'savory',
  prep_minutes: 30,
  fridge_days: 3,
  freezable: true,
  equipment: 'patelnia;Garnek;Patelnia',
  instructions: 'Ugotuj ryż. Usmaż kurczaka.',
  ...overrides,
});

export const ingredientRow = (overrides: Row = {}): Row => ({
  recipe_slug: 'kurczak-z-ryzem',
  product_slug: 'piers-z-kurczaka',
  quantity: 150,
  ...overrides,
});

export const rice = productRow({
  slug: 'ryz-basmati',
  name: 'Ryż basmati',
  category: 'dry_canned',
  kcal_per_100: 350,
  protein_per_100: 7,
  carbs_per_100: 78,
  fat_per_100: 1,
  package_size: 1000,
  package_label: 'opak. 1 kg',
});

export function importFiles({
  products = [productRow(), rice],
  recipes = [recipeRow()],
  ingredients = [ingredientRow(), ingredientRow({ product_slug: 'ryz-basmati', quantity: 70 })],
}: { products?: Row[]; recipes?: Row[]; ingredients?: Row[] } = {}): ImportFiles {
  return {
    'products.csv': csv(PRODUCT_HEADER, products),
    'recipes.csv': csv(RECIPE_HEADER, recipes),
    'recipe_ingredients.csv': csv(INGREDIENT_HEADER, ingredients),
  };
}
