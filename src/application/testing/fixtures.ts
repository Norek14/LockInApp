import type {
  Activity,
  Exercise,
  PantryStock,
  Product,
  Recipe,
  RecipeIngredient,
  ShoppingCheck,
  StockMovement,
  WeekPlan,
  WeekPlanItem,
  Workout,
  WorkoutSet,
  WorkoutTemplate,
} from '../../domain/model';

let seq = 0;
const nextId = (prefix: string) => `${prefix}-${String(++seq).padStart(4, '0')}`;

export const aProduct = (overrides: Partial<Product> = {}): Product => {
  const id = overrides.id ?? nextId('product');
  return {
    id,
    slug: id,
    name: 'Ryż basmati',
    category: 'dry_canned',
    baseUnit: 'g',
    kcal: 350,
    protein: 7,
    carbs: 78,
    fat: 1,
    packageSize: 1000,
    packageLabel: '1 kg',
    isStaple: false,
    ...overrides,
  };
};

export const aRecipe = (overrides: Partial<Recipe> = {}): Recipe => {
  const id = overrides.id ?? nextId('recipe');
  return {
    id,
    slug: id,
    name: 'Kurczak z ryżem',
    category: 'lunch',
    taste: 'savory',
    prepMinutes: 30,
    freezable: true,
    equipment: ['Patelnia'],
    instructions: 'Ugotuj ryż, usmaż kurczaka.',
    updatedAt: 1_700_000_000_000,
    ...overrides,
  };
};

export const anIngredient = (overrides: Partial<RecipeIngredient> = {}): RecipeIngredient => ({
  id: nextId('ingredient'),
  recipeId: 'recipe-x',
  productId: 'product-x',
  quantity: 100,
  ...overrides,
});

export const aStock = (overrides: Partial<PantryStock> = {}): PantryStock => ({
  productId: 'product-x',
  quantity: 500,
  lowFlag: false,
  updatedAt: 1_700_000_000_000,
  ...overrides,
});

export const aMovement = (overrides: Partial<StockMovement> = {}): StockMovement => ({
  id: nextId('movement'),
  productId: 'product-x',
  delta: 100,
  reason: 'PURCHASE',
  batchId: 'batch-x',
  createdAt: 1_700_000_000_000,
  ...overrides,
});

export const aWeekPlan = (overrides: Partial<WeekPlan> = {}): WeekPlan => ({
  id: nextId('plan'),
  weekStart: '2027-01-04',
  updatedAt: 1_700_000_000_000,
  ...overrides,
});

export const aWeekPlanItem = (overrides: Partial<WeekPlanItem> = {}): WeekPlanItem => ({
  id: nextId('item'),
  weekPlanId: 'plan-x',
  recipeId: 'recipe-x',
  portions: 4,
  portionsDone: 0,
  ...overrides,
});

export const aShoppingCheck = (overrides: Partial<ShoppingCheck> = {}): ShoppingCheck => ({
  id: nextId('check'),
  weekPlanId: 'plan-x',
  productId: 'product-x',
  packages: 1,
  ...overrides,
});

export const anExercise = (overrides: Partial<Exercise> = {}): Exercise => {
  const id = overrides.id ?? nextId('exercise');
  return {
    id,
    slug: id,
    name: 'Lat pulldown',
    muscle: 'back',
    pattern: 'vertical_pull',
    weightStep: 2500,
    ...overrides,
  };
};

export const aWorkoutTemplate = (overrides: Partial<WorkoutTemplate> = {}): WorkoutTemplate => ({
  id: nextId('template'),
  name: 'Góra A',
  position: 0,
  exercises: [],
  ...overrides,
});

export const aWorkout = (overrides: Partial<Workout> = {}): Workout => ({
  id: nextId('workout'),
  name: 'Góra A',
  startedAt: 1_700_000_000_000,
  entries: [],
  ...overrides,
});

export const anActivity = (overrides: Partial<Activity> = {}): Activity => ({
  id: nextId('activity'),
  kind: 'basketball',
  date: '2026-12-22',
  minutes: 90,
  ...overrides,
});

export const aWorkoutSet = (overrides: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: nextId('set'),
  workoutId: 'workout-x',
  entryId: 'entry-x',
  exerciseId: 'exercise-x',
  weight: 50_000,
  reps: 10,
  createdAt: 1_700_000_000_000,
  ...overrides,
});
