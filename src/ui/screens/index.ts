import { ArchiveScreen } from '../archive/ArchiveScreen';
import { BackupScreen } from '../backup/BackupScreen';
import { ImportScreen } from '../import/ImportScreen';
import type { ScreenMap } from '../navigation/routes';
import { ProductFormScreen } from '../products/ProductFormScreen';
import { ProductHistoryScreen } from '../products/ProductHistoryScreen';
import { RecipeDetailsScreen } from '../recipes/RecipeDetailsScreen';
import { RecipeFormScreen } from '../recipes/RecipeFormScreen';
import { TargetsScreen } from '../settings/TargetsScreen';
import { StockCheckScreen } from '../shopping/StockCheckScreen';
import { MoreScreen } from './MoreScreen';
import { PantryScreen } from './PantryScreen';
import { PlanScreen } from './PlanScreen';
import { RecipesScreen } from './RecipesScreen';
import { ShoppingScreen } from './ShoppingScreen';

export const defaultScreens: ScreenMap = {
  plan: PlanScreen,
  pantry: PantryScreen,
  recipes: RecipesScreen,
  shopping: ShoppingScreen,
  more: MoreScreen,
  archive: ArchiveScreen,
  backup: BackupScreen,
  import: ImportScreen,
  productForm: ProductFormScreen,
  productHistory: ProductHistoryScreen,
  recipeDetails: RecipeDetailsScreen,
  recipeForm: RecipeFormScreen,
  targets: TargetsScreen,
  stockCheck: StockCheckScreen,
};
