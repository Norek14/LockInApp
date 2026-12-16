import { ShieldAlert, ShieldCheck, Smartphone } from 'lucide-react';
import type { PersistenceState } from '../../application/ports';
import { useServices } from '../services/services-context';
import { useStorageStatus } from './useStorageStatus';

const copy: Record<PersistenceState, { label: string; description: string }> = {
  persistent: {
    label: 'Trwałe',
    description: 'System nie usunie danych aplikacji, nawet przy braku miejsca.',
  },
  'best-effort': {
    label: 'Nietrwałe – rób kopie',
    description:
      'System może usunąć dane przy braku miejsca lub po dłuższym nieużywaniu. Regularnie eksportuj kopię zapasową.',
  },
  unsupported: {
    label: 'Nietrwałe – rób kopie',
    description:
      'Przeglądarka nie podaje statusu przechowywania. Regularnie eksportuj kopię zapasową.',
  },
};

export function StorageStatusCard() {
  const status = useStorageStatus();
  const { environment } = useServices();
  const installed = environment.isInstalledApp();
  const persistent = status === 'persistent';
  const Icon = persistent ? ShieldCheck : ShieldAlert;

  return (
    <section aria-labelledby="storage-heading" className="flex flex-col gap-3">
      <h2 id="storage-heading" className="text-sm font-semibold text-neutral-500 uppercase">
        Przechowywanie danych
      </h2>

      <div className="flex gap-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-neutral-900">
        <Icon
          aria-hidden="true"
          className={`mt-0.5 size-6 shrink-0 ${persistent ? 'text-emerald-600' : 'text-amber-500'}`}
        />
        <div className="flex flex-col gap-1">
          <p className="font-semibold" data-testid="storage-status">
            {status === undefined ? 'Sprawdzam…' : copy[status].label}
          </p>
          {status !== undefined && (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {copy[status].description}
            </p>
          )}
        </div>
      </div>

      {!installed && (
        <div
          role="note"
          className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
        >
          <Smartphone aria-hidden="true" className="mt-0.5 size-6 shrink-0" />
          <div className="flex flex-col gap-1 text-sm">
            <p className="font-semibold">Otwórz LockIn z ikony na ekranie początkowym</p>
            <p>
              Dane w karcie przeglądarki są przechowywane osobno niż w zainstalowanej aplikacji i
              łatwiej je utracić. Zainstaluj: Udostępnij → „Do ekranu początkowego”.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
