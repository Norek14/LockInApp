import type { BaseUnit, ProductCategory } from '../../domain/model';

/** Nazwy działów sklepu w kolejności alejek. */
export const CATEGORY_LABELS: Readonly<Record<ProductCategory, string>> = {
  produce: 'Warzywa i owoce',
  bakery: 'Pieczywo',
  dairy_eggs: 'Nabiał i jajka',
  meat_fish: 'Mięso i ryby',
  frozen: 'Mrożonki',
  dry_canned: 'Sypkie i konserwy',
  sauces_spices: 'Sosy i przyprawy',
};

export const UNIT_LABELS: Readonly<Record<BaseUnit, string>> = { g: 'g', ml: 'ml', szt: 'szt.' };

/** Wartości odżywcze na 100 g/ml, bez zbędnych zer: „98 kcal · B 21,5 · W 0 · T 1,3”. */
export function formatMacros(p: {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}): string {
  const n = (value: number) => value.toLocaleString('pl', { maximumFractionDigits: 1 });
  return `${n(p.kcal)} kcal · B ${n(p.protein)} · W ${n(p.carbs)} · T ${n(p.fat)}`;
}
