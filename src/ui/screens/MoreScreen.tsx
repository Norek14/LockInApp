import { Archive, ChevronRight, DatabaseBackup, FileUp, Target } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { plural } from '../../domain/shared/plural';
import { Screen } from '../components/Screen';
import { useSavedTargets } from '../plan/usePlanTargets';
import { formatBackupDate } from '../backup/format';
import { useLastBackupAt } from '../backup/useLastBackupAt';
import { ARCHIVE_PATH, BACKUP_PATH, TARGETS_PATH } from '../settings/paths';
import { StorageStatusCard } from '../storage/StorageStatusCard';

export function MoreScreen() {
  const saved = useSavedTargets();
  const lastBackupAt = useLastBackupAt();
  const summary =
    saved &&
    `${String(saved.targets.kcal)} kcal · B ${String(saved.targets.protein)} · W ${String(saved.targets.carbs)} · T ${String(saved.targets.fat)} · ${String(saved.mealsPerDay)} ${plural(saved.mealsPerDay, 'posiłek', 'posiłki', 'posiłków')}`;
  return (
    <Screen title="Więcej">
      <div className="flex flex-col gap-6">
        <section aria-labelledby="settings-heading" className="flex flex-col gap-3">
          <h2 id="settings-heading" className="text-sm font-semibold text-neutral-500 uppercase">
            Ustawienia
          </h2>
          <MoreLink
            to={TARGETS_PATH}
            icon={<Target aria-hidden="true" className="size-6 text-emerald-600" />}
            label="Cele dzienne"
            detail={summary}
          />
        </section>
        <section aria-labelledby="data-heading" className="flex flex-col gap-3">
          <h2 id="data-heading" className="text-sm font-semibold text-neutral-500 uppercase">
            Dane
          </h2>
          <MoreLink
            to={BACKUP_PATH}
            icon={<DatabaseBackup aria-hidden="true" className="size-6 text-emerald-600" />}
            label="Kopia zapasowa"
            detail={
              lastBackupAt === undefined
                ? undefined
                : lastBackupAt === null
                  ? 'Jeszcze nie zrobiona'
                  : `Ostatnia: ${formatBackupDate(lastBackupAt)}`
            }
          />
          <MoreLink
            to={ARCHIVE_PATH}
            icon={<Archive aria-hidden="true" className="size-6 text-emerald-600" />}
            label="Archiwum"
          />
          <MoreLink
            to="/wiecej/import"
            icon={<FileUp aria-hidden="true" className="size-6 text-emerald-600" />}
            label="Import z arkusza"
          />
        </section>
        <StorageStatusCard />
      </div>
    </Screen>
  );
}

interface MoreLinkProps {
  readonly to: string;
  readonly icon: ReactNode;
  readonly label: string;
  readonly detail?: string | undefined;
}

function MoreLink({ to, icon, label, detail }: MoreLinkProps) {
  return (
    <Link
      to={to}
      className="flex min-h-14 items-center gap-3 rounded-2xl bg-white px-4 py-2 shadow-sm active:bg-neutral-100 dark:bg-neutral-900 dark:active:bg-neutral-800"
    >
      {icon}
      <span className="flex flex-1 flex-col">
        <span className="font-medium">{label}</span>
        {detail !== undefined && (
          <span className="text-sm text-neutral-500 tabular-nums">{detail}</span>
        )}
      </span>
      <ChevronRight aria-hidden="true" className="size-5 text-neutral-400" />
    </Link>
  );
}
