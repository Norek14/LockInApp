import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, ClipboardCheck } from 'lucide-react';
import { Link } from 'react-router';
import { formatBackupDateTime } from '../backup/format';
import { useServices } from '../services/services-context';
import { STOCK_CHECK_PATH } from './paths';

/** Wejście do „Kontroli przed zakupami” z datą ostatniej kontroli (US-4.4). */
export function StockCheckLink({
  week,
  current,
}: {
  readonly week: string;
  readonly current: string;
}) {
  const { settings } = useServices();
  const last = useLiveQuery(
    async () => (await settings.get('lastStockCheckAt')) ?? null,
    [settings],
  );
  const to = week === current ? STOCK_CHECK_PATH : `${STOCK_CHECK_PATH}?tydzien=${week}`;
  return (
    <Link
      to={to}
      className="flex min-h-14 items-center gap-3 rounded-2xl bg-white px-4 py-2 shadow-sm active:bg-neutral-100 dark:bg-neutral-900 dark:active:bg-neutral-800"
    >
      <ClipboardCheck aria-hidden="true" className="size-6 shrink-0 text-emerald-600" />
      <span className="flex flex-1 flex-col">
        <span className="font-medium">Kontrola przed zakupami</span>
        {last !== undefined && (
          <span className="text-sm text-neutral-500">
            {last === null
              ? 'Sprawdź stan produktów z planu'
              : `Ostatnia: ${formatBackupDateTime(last)}`}
          </span>
        )}
      </span>
      <ChevronRight aria-hidden="true" className="size-5 text-neutral-400" />
    </Link>
  );
}
