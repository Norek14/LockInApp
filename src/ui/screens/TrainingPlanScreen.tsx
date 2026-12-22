import { Screen } from '../components/Screen';

/** Szablony treningów — US-10.4. */
export function TrainingPlanScreen() {
  return (
    <Screen title="Plan treningowy">
      <p className="py-8 text-center text-neutral-600 dark:text-neutral-400">
        Tu ułożysz stałe treningi, np. „Dół A”.
      </p>
    </Screen>
  );
}
