import { useLiveQuery } from 'dexie-react-hooks';
import { ArchiveRestore } from 'lucide-react';
import { restoreProduct } from '../../application/products/archive-product';
import { restoreRecipe } from '../../application/recipes/archive-recipe';
import { restoreExercise } from '../../application/training/archive-exercise';
import { restoreTemplate } from '../../application/training/workout-template';
import type { Id } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import type { Result } from '../../domain/shared/result';
import { formatBackupDate } from '../backup/format';
import { Screen } from '../components/Screen';
import { useServices } from '../services/services-context';
import { MORE_PATH } from '../settings/paths';
import { useToast } from '../toast/toast-context';

interface ArchivedRow {
  readonly id: Id;
  readonly name: string;
  readonly archivedAt: number;
}

const archivedOnly = <T extends { archivedAt?: number }>(rows: readonly T[]) =>
  rows.filter((r): r is T & { archivedAt: number } => r.archivedAt !== undefined);

/** Zarchiwizowane przepisy, produkty, ćwiczenia i treningi z przywracaniem — US-2.3, US-3.5, E10. */
export function ArchiveScreen() {
  const services = useServices();
  const recipes = useLiveQuery(
    async () => archivedOnly(await services.recipes.list({ includeArchived: true })),
    [services],
  );
  const products = useLiveQuery(
    async () => archivedOnly(await services.products.list({ includeArchived: true })),
    [services],
  );
  const exercises = useLiveQuery(
    async () => archivedOnly(await services.exercises.list({ includeArchived: true })),
    [services],
  );
  const templates = useLiveQuery(
    async () => archivedOnly(await services.workoutTemplates.list({ includeArchived: true })),
    [services],
  );

  return (
    <Screen title="Archiwum" backTo={MORE_PATH}>
      <div className="flex flex-col gap-6 pb-24">
        <ArchiveSection
          title="Przepisy"
          empty="Brak zarchiwizowanych przepisów"
          rows={recipes}
          restore={(id) => restoreRecipe(services, { recipeId: id })}
        />
        <ArchiveSection
          title="Produkty"
          empty="Brak zarchiwizowanych produktów"
          rows={products}
          restore={(id) => restoreProduct(services, { productId: id })}
        />
        <ArchiveSection
          title="Ćwiczenia"
          empty="Brak zarchiwizowanych ćwiczeń"
          rows={exercises}
          restore={(id) => restoreExercise(services, { exerciseId: id })}
        />
        <ArchiveSection
          title="Treningi"
          empty="Brak zarchiwizowanych treningów"
          rows={templates}
          restore={(id) => restoreTemplate(services, { templateId: id })}
        />
      </div>
    </Screen>
  );
}

function ArchiveSection({
  title,
  empty,
  rows,
  restore,
}: {
  readonly title: string;
  readonly empty: string;
  readonly rows: readonly ArchivedRow[] | undefined;
  readonly restore: (id: Id) => Promise<Result<unknown, DomainError>>;
}) {
  const toast = useToast();
  const onRestore = async (row: ArchivedRow) => {
    const result = await restore(row.id);
    if (result.ok) toast.show(`Przywrócono: ${row.name}`, 'success');
    else toast.showError(result.error);
  };

  return (
    <section aria-labelledby={`archive-${title}`} className="flex flex-col gap-3">
      <h2 id={`archive-${title}`} className="text-sm font-semibold text-neutral-500 uppercase">
        {title}
      </h2>
      {rows === undefined ? null : rows.length === 0 ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{empty}</p>
      ) : (
        <ul
          aria-label={title}
          className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
        >
          {rows.map((row) => (
            <li key={row.id} className="flex min-h-14 items-center gap-3 py-2 pl-4">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">{row.name}</span>
                <span className="text-sm text-neutral-500 tabular-nums">
                  Zarchiwizowano {formatBackupDate(row.archivedAt)}
                </span>
              </span>
              <button
                type="button"
                aria-label={`Przywróć: ${row.name}`}
                onClick={() => void onRestore(row)}
                className="flex min-h-11 shrink-0 items-center gap-1.5 px-4 font-semibold text-emerald-700 dark:text-emerald-400"
              >
                <ArchiveRestore aria-hidden="true" className="size-5" />
                Przywróć
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
