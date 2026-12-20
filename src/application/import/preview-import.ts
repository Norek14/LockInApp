import type { Id, RecipeIngredient } from '../../domain/model';
import type { AppServices } from '../services';
import { archiveBlockers, diffImport, type ArchiveExclusions, type ImportPlan } from './diff';
import { hasCritical, sortIssues } from './issues';
import type { ImportFiles, ImportIssue } from './types';
import { validateImportFiles } from './validate-files';

export interface ImportPreview {
  /** Problemy plików (bez blokad archiwizacji — te zależą od wyboru, patrz `importIssues`). */
  readonly issues: readonly ImportIssue[];
  /** `null`, gdy pliki mają błędy krytyczne — diff nie jest wtedy liczony. */
  readonly plan: ImportPlan | null;
}

/** Podgląd importu (US-1.2): walidacja + diff z bazą. Niczego nie zapisuje. */
export async function previewImport(
  services: Pick<AppServices, 'csv' | 'products' | 'recipes'>,
  files: ImportFiles,
): Promise<ImportPreview> {
  const { bundle, issues } = validateImportFiles(files, services.csv);
  if (hasCritical(issues)) return { issues: sortIssues(issues), plan: null };

  const [products, recipes] = await Promise.all([
    services.products.list({ includeArchived: true }),
    services.recipes.list({ includeArchived: true }),
  ]);
  const ingredientsByRecipe = new Map<Id, RecipeIngredient[]>();
  for (const recipe of recipes) {
    ingredientsByRecipe.set(recipe.id, await services.recipes.getIngredients(recipe.id));
  }

  const plan = diffImport(bundle, { products, recipes, ingredientsByRecipe });
  return { issues: sortIssues(issues), plan };
}

/** Wszystkie problemy dla bieżącego wyboru archiwizacji; „Importuj” jest aktywny tylko bez krytycznych. */
export function importIssues(preview: ImportPreview, exclusions: ArchiveExclusions): ImportIssue[] {
  const blockers = preview.plan ? archiveBlockers(preview.plan, exclusions) : [];
  return sortIssues([...preview.issues, ...blockers]);
}
