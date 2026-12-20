import { ChevronRight, FileUp } from 'lucide-react';
import { Link } from 'react-router';
import { Screen } from '../components/Screen';
import { StorageStatusCard } from '../storage/StorageStatusCard';

export function MoreScreen() {
  return (
    <Screen title="Więcej">
      <div className="flex flex-col gap-6">
        <section aria-labelledby="data-heading" className="flex flex-col gap-3">
          <h2 id="data-heading" className="text-sm font-semibold text-neutral-500 uppercase">
            Dane
          </h2>
          <Link
            to="/wiecej/import"
            className="flex min-h-14 items-center gap-3 rounded-2xl bg-white px-4 shadow-sm active:bg-neutral-100 dark:bg-neutral-900 dark:active:bg-neutral-800"
          >
            <FileUp aria-hidden="true" className="size-6 text-emerald-600" />
            <span className="flex-1 font-medium">Import z arkusza</span>
            <ChevronRight aria-hidden="true" className="size-5 text-neutral-400" />
          </Link>
        </section>
        <StorageStatusCard />
      </div>
    </Screen>
  );
}
