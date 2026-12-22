import { Screen } from '../components/Screen';

/** Zapis treningu — US-10.5. */
export function WorkoutScreen() {
  return (
    <Screen title="Trening">
      <p className="py-8 text-center text-neutral-600 dark:text-neutral-400">
        Tu będziesz zapisywać serie. Na razie dodaj swoje ćwiczenia w zakładce obok.
      </p>
    </Screen>
  );
}
