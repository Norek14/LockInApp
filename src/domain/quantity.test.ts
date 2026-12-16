import { describe, expect, it } from 'vitest';
import { sumQuantities, toBaseQuantity, type BaseQuantity } from './quantity';

const q = (n: number): BaseQuantity => {
  const r = toBaseQuantity(n);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe('toBaseQuantity', () => {
  it('przyjmuje nieujemne liczby całkowite', () => {
    expect(toBaseQuantity(0)).toEqual({ ok: true, value: 0 });
    expect(toBaseQuantity(250)).toEqual({ ok: true, value: 250 });
  });

  it.each([1.5, -1, Number.NaN, Number.POSITIVE_INFINITY])('odrzuca %s', (value) => {
    const result = toBaseQuantity(value);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('INVALID_QUANTITY');
  });
});

describe('sumQuantities', () => {
  it('sumuje ilości bez błędów zaokrągleń', () => {
    expect(sumQuantities([q(100), q(200), q(300)])).toBe(600);
  });

  it('zwraca 0 dla pustej listy', () => {
    expect(sumQuantities([])).toBe(0);
  });
});
