import type { ImportIssue } from './types';

/** Np. `products.csv, wiersz 14, kcal_per_100: kcal musi być ≥ 0`. */
export function formatIssue({ file, line, column, message }: ImportIssue): string {
  const location = [file, line === undefined ? null : `wiersz ${String(line)}`, column ?? null]
    .filter((part) => part !== null)
    .join(', ');
  return `${location}: ${message}`;
}

export const hasCritical = (issues: readonly ImportIssue[]): boolean =>
  issues.some((issue) => issue.level === 'critical');

const fileOrder = ['products.csv', 'recipes.csv', 'recipe_ingredients.csv'];

/** Najpierw krytyczne, potem plikami i liniami — tak, jak poprawia się arkusz. */
export function sortIssues(issues: readonly ImportIssue[]): ImportIssue[] {
  return [...issues].sort(
    (a, b) =>
      (a.level === b.level ? 0 : a.level === 'critical' ? -1 : 1) ||
      fileOrder.indexOf(a.file) - fileOrder.indexOf(b.file) ||
      (a.line ?? 0) - (b.line ?? 0),
  );
}
