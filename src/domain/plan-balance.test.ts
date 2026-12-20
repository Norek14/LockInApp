import { describe, expect, it } from 'vitest';
import {
  carbsTarget,
  DEFAULT_MACRO_TARGETS,
  macroBalance,
  missingMeals,
  weekMacros,
} from './plan-balance';

describe('weekMacros', () => {
  it('sumuje porcje × makro porcji i dzieli przez 7 dni', () => {
    const week = weekMacros([
      { macros: { kcal: 797, protein: 68, carbs: 87, fat: 18 }, portions: 4 },
      { macros: { kcal: 624, protein: 40, carbs: 80, fat: 15 }, portions: 2 },
    ]);
    expect(week.portions).toBe(6);
    expect(week.total).toEqual({ kcal: 4436, protein: 352, carbs: 508, fat: 102 });
    expect(week.daily.kcal).toBeCloseTo(4436 / 7);
  });

  it('pusty plan ma zero', () => {
    expect(weekMacros([])).toEqual({
      total: { kcal: 0, protein: 0, carbs: 0, fat: 0 },
      daily: { kcal: 0, protein: 0, carbs: 0, fat: 0 },
      portions: 0,
    });
  });
});

describe('macroBalance', () => {
  it('16 170 kcal na tydzień przy celu 2500 → 2310 dziennie, −190', () => {
    const { daily } = weekMacros([
      { macros: { kcal: 16_170, protein: 1330, carbs: 1946, fat: 490 }, portions: 1 },
    ]);
    const [kcal, protein, carbs, fat] = macroBalance(daily, DEFAULT_MACRO_TARGETS);

    expect(kcal).toMatchObject({
      key: 'kcal',
      value: 2310,
      target: 2500,
      diff: -190,
      onTarget: true,
    });
    expect(kcal?.deviation).toBeCloseTo(0.076);
    expect(protein).toMatchObject({ key: 'protein', value: 190, diff: 0, onTarget: true });
    expect(carbs).toMatchObject({ key: 'carbs', value: 278, target: 278, onTarget: true });
    expect(fat).toMatchObject({ key: 'fat', value: 70, onTarget: true });
  });

  it('odchylenie powyżej 10% jest wyróżnione', () => {
    const [kcal] = macroBalance(
      { kcal: 2800, protein: 190, carbs: 278, fat: 70 },
      DEFAULT_MACRO_TARGETS,
    );
    expect(kcal).toMatchObject({ diff: 300, onTarget: false });
  });
});

describe('cele i brakujące posiłki', () => {
  it('cel węglowodanów dopełnia kalorie: 2500 / 190 / 70 → 278 g', () => {
    expect(carbsTarget(2500, 190, 70)).toBe(278);
    expect(DEFAULT_MACRO_TARGETS.carbs).toBe(278);
    expect(carbsTarget(1000, 200, 50)).toBe(0);
  });

  it('brakuje 7 × posiłki dziennie − porcje', () => {
    expect(missingMeals(20, 4)).toBe(8);
    expect(missingMeals(28, 4)).toBe(0);
    expect(missingMeals(30, 4)).toBe(0);
  });
});
