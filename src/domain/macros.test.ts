import { describe, expect, it } from 'vitest';
import { kcalDeviation, macroMassPer100, recipeMacros } from './macros';

const skyr = { baseUnit: 'g', kcal: 63, protein: 11, carbs: 4, fat: 0.2 } as const;
const milk = { baseUnit: 'ml', kcal: 50, protein: 3.3, carbs: 4.8, fat: 2 } as const;
const tortilla = {
  baseUnit: 'szt',
  gramsPerPiece: 62,
  kcal: 300,
  protein: 8,
  carbs: 50,
  fat: 7,
} as const;

describe('recipeMacros', () => {
  it('sumuje składniki w g i ml na 100 jednostek', () => {
    const m = recipeMacros([
      { product: skyr, quantity: 150 },
      { product: milk, quantity: 200 },
    ]);
    expect(m.kcal).toBeCloseTo(94.5 + 100);
    expect(m.protein).toBeCloseTo(16.5 + 6.6);
    expect(m.carbs).toBeCloseTo(6 + 9.6);
    expect(m.fat).toBeCloseTo(0.3 + 4);
  });

  it('dla szt przelicza przez gramsPerPiece (2 tortille po 62 g)', () => {
    const m = recipeMacros([{ product: tortilla, quantity: 2 }]);
    expect(m.kcal).toBeCloseTo(1.24 * 300);
    expect(m.protein).toBeCloseTo(1.24 * 8);
    expect(m.carbs).toBeCloseTo(1.24 * 50);
    expect(m.fat).toBeCloseTo(1.24 * 7);
  });

  it('pusty przepis ma zerowe makro', () => {
    expect(recipeMacros([])).toEqual({ kcal: 0, protein: 0, carbs: 0, fat: 0 });
  });
});

describe('reguły produktu', () => {
  it('liczy masę makro na 100 g', () => {
    expect(macroMassPer100({ protein: 60, carbs: 30, fat: 15 })).toBe(105);
  });

  it('liczy odchylenie kcal od 4/4/9', () => {
    expect(kcalDeviation({ kcal: 100, protein: 10, carbs: 10, fat: 2 })).toBeCloseTo(0.02);
    expect(kcalDeviation({ kcal: 10, protein: 1, carbs: 0, fat: 0 })).toBeCloseTo(0.6);
    expect(kcalDeviation({ kcal: 0, protein: 0, carbs: 0, fat: 0 })).toBe(0);
  });
});
