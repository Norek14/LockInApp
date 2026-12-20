import { ChevronRight } from 'lucide-react';
import {
  CHANGE_KINDS,
  countChanges,
  type ChangeKind,
  type FieldChange,
} from '../../application/import/diff';
import { KIND_LABELS } from './labels';

interface Change {
  readonly kind: ChangeKind;
  readonly slug: string;
  readonly name: string;
  readonly changes: readonly FieldChange[];
}

interface ChangeSectionProps {
  readonly title: string;
  readonly changes: readonly Change[];
  /** Slugi odznaczone w grupie „Do archiwizacji”. */
  readonly excluded: ReadonlySet<string>;
  readonly onToggleArchive: (slug: string) => void;
}

const truncate = (value: string, max = 80) =>
  value.length > max ? `${value.slice(0, max)}…` : value;

export function ChangeSection({ title, changes, excluded, onToggleArchive }: ChangeSectionProps) {
  const counts = countChanges(changes);
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold text-neutral-500 uppercase">{title}</h2>
      <div className="overflow-hidden rounded-2xl bg-white shadow-sm dark:bg-neutral-900">
        {CHANGE_KINDS.filter((kind) => counts[kind] > 0).map((kind) => (
          <details
            key={kind}
            open={kind === 'changed' || kind === 'archive' || kind === 'restore'}
            className="group border-b border-neutral-100 last:border-b-0 dark:border-neutral-800"
          >
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4">
              <ChevronRight
                aria-hidden="true"
                className="size-4 text-neutral-400 transition-transform group-open:rotate-90"
              />
              <span className="flex-1 font-medium">{KIND_LABELS[kind]}</span>
              <span
                data-testid={`count-${title}-${kind}`}
                className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-sm font-semibold tabular-nums dark:bg-neutral-800"
              >
                {counts[kind]}
              </span>
            </summary>
            <ul className="flex flex-col gap-2 px-4 pb-3">
              {changes
                .filter((c) => c.kind === kind)
                .map((change) => (
                  <li key={change.slug} className="text-sm">
                    {kind === 'archive' ? (
                      <label className="flex min-h-11 items-center gap-3">
                        <input
                          type="checkbox"
                          checked={!excluded.has(change.slug)}
                          onChange={() => {
                            onToggleArchive(change.slug);
                          }}
                          className="size-5 accent-emerald-600"
                        />
                        <span>
                          {change.name} <span className="text-neutral-500">({change.slug})</span>
                        </span>
                      </label>
                    ) : (
                      <>
                        <p>
                          {change.name} <span className="text-neutral-500">({change.slug})</span>
                        </p>
                        {change.changes.length > 0 && (
                          <ul className="mt-1 flex flex-col gap-0.5 border-l-2 border-emerald-200 pl-3 text-neutral-600 dark:border-emerald-900 dark:text-neutral-400">
                            {change.changes.map((field) => (
                              <li key={field.label} className="break-words">
                                {field.label}: <s>{truncate(field.before)}</s> →{' '}
                                <strong className="font-semibold text-neutral-900 dark:text-neutral-100">
                                  {truncate(field.after)}
                                </strong>
                              </li>
                            ))}
                          </ul>
                        )}
                      </>
                    )}
                  </li>
                ))}
            </ul>
          </details>
        ))}
      </div>
    </section>
  );
}
