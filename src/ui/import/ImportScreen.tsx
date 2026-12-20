import { FileUp } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router';
import { applyImport } from '../../application/import/apply-import';
import { countChanges, type ArchiveExclusions } from '../../application/import/diff';
import { hasCritical } from '../../application/import/issues';
import {
  importIssues,
  previewImport,
  type ImportPreview,
} from '../../application/import/preview-import';
import {
  IMPORT_FILES,
  type ImportFileName,
  type ImportFiles,
} from '../../application/import/types';
import { Screen } from '../components/Screen';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { ChangeSection } from './ChangeSection';
import { IssueList } from './IssueList';
import { summaryText } from './labels';

const BACK = '/wiecej';

type State =
  | { readonly step: 'select' }
  | { readonly step: 'loading' }
  | {
      readonly step: 'preview';
      readonly preview: ImportPreview;
      readonly ignored: readonly string[];
    };

const isImportFile = (name: string): name is ImportFileName =>
  (IMPORT_FILES as readonly string[]).includes(name);

export function ImportScreen() {
  const services = useServices();
  const toast = useToast();
  const navigate = useNavigate();
  const [state, setState] = useState<State>({ step: 'select' });
  const [excludedProducts, setExcludedProducts] = useState<ReadonlySet<string>>(new Set());
  const [excludedRecipes, setExcludedRecipes] = useState<ReadonlySet<string>>(new Set());
  const [applying, setApplying] = useState(false);

  const onFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = [...(event.target.files ?? [])];
    event.target.value = '';
    if (selected.length === 0) return;
    setState({ step: 'loading' });
    const files: ImportFiles = {};
    const ignored: string[] = [];
    for (const file of selected) {
      const name = file.name.toLowerCase();
      if (isImportFile(name)) files[name] = await file.text();
      else ignored.push(file.name);
    }
    setExcludedProducts(new Set());
    setExcludedRecipes(new Set());
    setState({ step: 'preview', preview: await previewImport(services, files), ignored });
  };

  const exclusions: ArchiveExclusions = { products: excludedProducts, recipes: excludedRecipes };
  const preview = state.step === 'preview' ? state.preview : null;
  const issues = preview ? importIssues(preview, exclusions) : [];
  const plan = preview?.plan ?? null;
  const pending = plan
    ? [
        countChanges(plan.products, excludedProducts),
        countChanges(plan.recipes, excludedRecipes),
      ].reduce((sum, c) => sum + c.new + c.changed + c.restore + c.archive, 0)
    : 0;
  const canImport = plan !== null && !hasCritical(issues) && pending > 0 && !applying;

  const toggle = (set: ReadonlySet<string>, slug: string) => {
    const next = new Set(set);
    if (!next.delete(slug)) next.add(slug);
    return next;
  };

  const onImport = async () => {
    if (!plan) return;
    setApplying(true);
    try {
      const result = await applyImport(services, plan, exclusions);
      if (!result.ok) {
        toast.showError(result.error);
        return;
      }
      toast.show(summaryText(result.value), 'success');
      void navigate(BACK);
    } finally {
      setApplying(false);
    }
  };

  return (
    <Screen title="Import z arkusza" backTo={BACK}>
      <div className="flex flex-col gap-6 pb-24">
        <section className="flex flex-col gap-3">
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Wybierz naraz trzy pliki wyeksportowane z arkusza: <code>products.csv</code>,{' '}
            <code>recipes.csv</code> i <code>recipe_ingredients.csv</code>. Przed zapisem zobaczysz,
            co się zmieni.
          </p>
          <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-400 px-4 font-semibold text-emerald-700 active:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-400 dark:active:bg-emerald-950">
            <FileUp aria-hidden="true" className="size-5" />
            {state.step === 'select' ? 'Wybierz pliki CSV' : 'Wybierz pliki ponownie'}
            <input
              type="file"
              multiple
              accept=".csv,text/csv"
              aria-label="Wybierz pliki CSV"
              className="sr-only"
              onChange={(event) => void onFiles(event)}
            />
          </label>
          {state.step === 'preview' && state.ignored.length > 0 && (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              Pominięto pliki o innych nazwach: {state.ignored.join(', ')}.
            </p>
          )}
        </section>

        {state.step === 'loading' && <p role="status">Sprawdzam pliki…</p>}

        {preview && <IssueList issues={issues} />}

        {plan && (
          <>
            <ChangeSection
              title="Produkty"
              changes={plan.products}
              excluded={excludedProducts}
              onToggleArchive={(slug) => {
                setExcludedProducts((set) => toggle(set, slug));
              }}
            />
            <ChangeSection
              title="Przepisy"
              changes={plan.recipes}
              excluded={excludedRecipes}
              onToggleArchive={(slug) => {
                setExcludedRecipes((set) => toggle(set, slug));
              }}
            />
          </>
        )}
      </div>

      {preview && (
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 border-t border-neutral-200 bg-neutral-50/95 px-4 py-3 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95">
          <div className="mx-auto flex max-w-xl gap-3">
            <button
              type="button"
              onClick={() => void navigate(BACK)}
              disabled={applying}
              className="min-h-12 flex-1 rounded-xl border border-neutral-300 font-semibold dark:border-neutral-700"
            >
              Anuluj
            </button>
            <button
              type="button"
              onClick={() => void onImport()}
              disabled={!canImport}
              className="min-h-12 flex-[2] rounded-xl bg-emerald-600 font-semibold text-white active:bg-emerald-700 disabled:bg-neutral-300 disabled:text-neutral-500 dark:disabled:bg-neutral-800"
            >
              {applying
                ? 'Importuję…'
                : plan && pending === 0 && !hasCritical(issues)
                  ? 'Brak zmian'
                  : 'Importuj'}
            </button>
          </div>
        </div>
      )}
    </Screen>
  );
}
