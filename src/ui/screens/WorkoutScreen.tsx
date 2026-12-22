import { Screen } from '../components/Screen';
import { ActiveWorkout } from '../training/ActiveWorkout';
import { StartWorkout } from '../training/StartWorkout';
import { useWorkout } from '../training/useWorkout';

/** Trening: wybór i start albo zapis trwającego (US-10.5). */
export function WorkoutScreen() {
  const data = useWorkout();
  return (
    <Screen title={data?.active?.workout.name ?? 'Trening'}>
      {data === undefined ? (
        <p role="status" className="py-8 text-center text-neutral-500">
          Wczytuję trening…
        </p>
      ) : data.active ? (
        <ActiveWorkout key={data.active.workout.id} data={data.active} />
      ) : (
        <StartWorkout templates={data.templates} next={data.next} />
      )}
    </Screen>
  );
}
