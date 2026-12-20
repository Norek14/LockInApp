import { CircleAlert, Copy, TriangleAlert } from 'lucide-react';
import { formatIssue } from '../../application/import/issues';
import type { ImportIssue } from '../../application/import/types';
import { useToast } from '../toast/toast-context';

export function IssueList({ issues }: { readonly issues: readonly ImportIssue[] }) {
  const toast = useToast();
  if (issues.length === 0) return null;

  const critical = issues.filter((i) => i.level === 'critical');
  const warnings = issues.filter((i) => i.level === 'warning');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(issues.map(formatIssue).join('\n'));
      toast.show('Skopiowano listę problemów', 'success');
    } catch {
      toast.show('Nie udało się skopiować do schowka', 'error');
    }
  };

  return (
    <section aria-label="Problemy w plikach" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-neutral-500 uppercase">Problemy w plikach</h2>
        <button
          type="button"
          onClick={() => void copy()}
          className="flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-emerald-700 active:bg-emerald-50 dark:text-emerald-400 dark:active:bg-emerald-950"
        >
          <Copy aria-hidden="true" className="size-4" />
          Kopiuj do schowka
        </button>
      </div>
      {critical.length > 0 && (
        <IssueGroup
          title={`Błędy krytyczne (${String(critical.length)}) – popraw arkusz i wybierz pliki ponownie`}
          issues={critical}
          tone="critical"
        />
      )}
      {warnings.length > 0 && (
        <IssueGroup
          title={`Ostrzeżenia (${String(warnings.length)}) – import jest możliwy`}
          issues={warnings}
          tone="warning"
        />
      )}
    </section>
  );
}

function IssueGroup({
  title,
  issues,
  tone,
}: {
  readonly title: string;
  readonly issues: readonly ImportIssue[];
  readonly tone: 'critical' | 'warning';
}) {
  const Icon = tone === 'critical' ? CircleAlert : TriangleAlert;
  const styles =
    tone === 'critical'
      ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100'
      : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100';
  return (
    <div
      role={tone === 'critical' ? 'alert' : undefined}
      className={`rounded-2xl border p-4 ${styles}`}
    >
      <p className="mb-2 flex items-center gap-2 font-semibold">
        <Icon aria-hidden="true" className="size-5 shrink-0" />
        {title}
      </p>
      <ul className="flex flex-col gap-1.5 text-sm">
        {issues.map((issue, index) => (
          <li key={index} className="break-words">
            {formatIssue(issue)}
          </li>
        ))}
      </ul>
    </div>
  );
}
