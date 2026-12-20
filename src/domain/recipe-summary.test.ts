import { describe, expect, it } from 'vitest';
import type { Product, Recipe, RecipeIngredient } from './model';
import {
  filterRecipes,
  proteinPer100Kcal,
  roundMacros,
  summarizeRecipes,
  type RecipeSummary,
} from './recipe-summary';

const product = (id: string, fields: Partial<Product>): Product => ({
  id,
  slug: id,
  name: id,
  category: 'dry_canned',
  baseUnit: 'g',
  kcal: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  packageSize: 1,
  isStaple: false,
  ...fields,
});

const recipe = (id: string, fields: Partial<Recipe> = {}): Recipe => ({
  id,
  slug: id,
  name: id,
  category: 'lunch',
  taste: 'savory',
  prepMinutes: 30,
  freezable: false,
  equipment: [],
  instructions: '',
  updatedAt: 0,
  ...fields,
});

const ingredient = (recipeId: string, productId: string, quantity: number): RecipeIngredient => ({
  id: `${recipeId}-${productId}`,
  recipeId,
  productId,
  quantity,
});

const CHICKEN = product('kurczak', { kcal: 110, protein: 23, carbs: 0, fat: 1.5 });
const RICE = product('ryz', { kcal: 350, protein: 7, carbs: 78, fat: 1 });
const EGG = product('jajko', {
  baseUnit: 'szt',
  gramsPerPiece: 60,
  kcal: 140,
  protein: 12.6,
  carbs: 0.8,
  fat: 9.9,
});

describe('summarizeRecipes', () => {
  it('liczy makro porcji dla g i szt. (przez gramsPerPiece)', () => {
    const [summary] = summarizeRecipes(
      [recipe('r1')],
      [ingredient('r1', 'kurczak', 200), ingredient('r1', 'ryz', 80), ingredient('r1', 'jajko', 2)],
      [CHICKEN, RICE, EGG],
    );
    // 200 g kurczaka + 80 g ryżu + 2 × 60 g jajek
    expect(summary?.macros.kcal).toBeCloseTo(220 + 280 + 168);
    expect(summary?.macros.protein).toBeCloseTo(46 + 5.6 + 15.12);
    expect(summary?.missingProducts).toBe(0);
  });

  it('przepis bez składników ma zero, a brakujący produkt jest liczony osobno', () => {
    const summaries = summarizeRecipes(
      [recipe('pusty'), recipe('r1')],
      [ingredient('r1', 'kurczak', 100), ingredient('r1', 'usuniety', 50)],
      [CHICKEN],
    );
    expect(summaries.map((s) => [s.recipe.id, s.macros.kcal, s.missingProducts])).toEqual([
      ['pusty', 0, 0],
      ['r1', 110, 1],
    ]);
  });
});

describe('proteinPer100Kcal i roundMacros', () => {
  it('liczy gramy białka na 100 kcal, 0 dla przepisu bez kalorii', () => {
    expect(proteinPer100Kcal({ kcal: 400, protein: 40, carbs: 0, fat: 0 })).toBe(10);
    expect(proteinPer100Kcal({ kcal: 0, protein: 0, carbs: 0, fat: 0 })).toBe(0);
  });

  it('zaokrągla kcal do całości, makroskładniki do 0,1 g', () => {
    expect(roundMacros({ kcal: 667.5, protein: 66.72, carbs: 63.04, fat: 24.85 })).toEqual({
      kcal: 668,
      protein: 66.7,
      carbs: 63,
      fat: 24.9,
    });
  });
});

describe('filterRecipes', () => {
  const summary = (r: Recipe, kcal: number, protein: number): RecipeSummary => ({
    recipe: r,
    macros: { kcal, protein, carbs: 0, fat: 0 },
    proteinPer100Kcal: proteinPer100Kcal({ kcal, protein, carbs: 0, fat: 0 }),
    missingProducts: 0,
  });
  const ALL = [
    summary(
      recipe('Butter chicken', { category: 'lunch', freezable: true, prepMinutes: 40 }),
      600,
      45,
    ),
    summary(recipe('Gulasz', { category: 'lunch', freezable: true, prepMinutes: 90 }), 500, 50),
    summary(recipe('Sałatka', { category: 'lunch', freezable: false, prepMinutes: 10 }), 300, 20),
    summary(recipe('Owsianka', { category: 'breakfast', taste: 'sweet', prepMinutes: 5 }), 400, 25),
    summary(recipe('Omlet', { category: 'breakfast', freezable: true, prepMinutes: 10 }), 350, 28),
  ];
  const names = (list: RecipeSummary[]) => list.map((s) => s.recipe.name);

  it('„Obiad” + „Do mrożenia” zostawia tylko obiady do mrożenia', () => {
    expect(names(filterRecipes(ALL, { category: 'lunch', freezable: true }))).toEqual([
      'Butter chicken',
      'Gulasz',
    ]);
  });

  it('filtruje po smaku, czasie i nazwie', () => {
    expect(names(filterRecipes(ALL, { taste: 'sweet' }))).toEqual(['Owsianka']);
    expect(names(filterRecipes(ALL, { maxMinutes: 10 }))).toEqual(['Omlet', 'Owsianka', 'Sałatka']);
    expect(names(filterRecipes(ALL, { query: 'salatka' }))).toEqual(['Sałatka']);
  });

  it('sortuje po białku na 100 kcal malejąco', () => {
    expect(names(filterRecipes(ALL, {}, 'protein_density'))).toEqual([
      'Gulasz', // 10
      'Omlet', // 8
      'Butter chicken', // 7,5
      'Sałatka', // 6,67
      'Owsianka', // 6,25
    ]);
  });

  it('sortuje po kcal i czasie rosnąco, remisy po nazwie', () => {
    expect(names(filterRecipes(ALL, {}, 'kcal'))[0]).toBe('Sałatka');
    expect(names(filterRecipes(ALL, {}, 'time'))).toEqual([
      'Owsianka',
      'Omlet',
      'Sałatka',
      'Butter chicken',
      'Gulasz',
    ]);
  });
});
