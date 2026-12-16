import { Screen } from '../components/Screen';
import { StorageStatusCard } from '../storage/StorageStatusCard';

export function MoreScreen() {
  return (
    <Screen title="Więcej">
      <div className="flex flex-col gap-6">
        <StorageStatusCard />
        <p className="text-neutral-600 dark:text-neutral-400">
          Ustawienia, import i kopie zapasowe pojawią się tutaj.
        </p>
      </div>
    </Screen>
  );
}
