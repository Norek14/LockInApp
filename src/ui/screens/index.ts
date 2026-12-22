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
import { ExerciseFormScreen } from '../training/ExerciseFormScreen';
import { TemplateFormScreen } from '../training/TemplateFormScreen';
import { ExercisesScreen } from './ExercisesScreen';
import { MoreScreen } from './MoreScreen';
import { PantryScreen } from './PantryScreen';
import { PlanScreen } from './PlanScreen';
import { RecipesScreen } from './RecipesScreen';
import { ShoppingScreen } from './ShoppingScreen';
import { TrainingPlanScreen } from './TrainingPlanScreen';
import { WorkoutScreen } from './WorkoutScreen';

export const defaultScreens: ScreenMap = {
  plan: PlanScreen,
  pantry: PantryScreen,
  recipes: RecipesScreen,
  shopping: ShoppingScreen,
  workout: WorkoutScreen,
  trainingPlan: TrainingPlanScreen,
  exercises: ExercisesScreen,
  more: MoreScreen,
  archive: ArchiveScreen,
  backup: BackupScreen,
  exerciseForm: ExerciseFormScreen,
  import: ImportScreen,
  productForm: ProductFormScreen,
  productHistory: ProductHistoryScreen,
  recipeDetails: RecipeDetailsScreen,
  recipeForm: RecipeFormScreen,
  targets: TargetsScreen,
  templateForm: TemplateFormScreen,
  stockCheck: StockCheckScreen,
};
