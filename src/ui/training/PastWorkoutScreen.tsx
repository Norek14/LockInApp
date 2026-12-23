import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { deleteFinishedWorkout } from '../../application/training/workout';
import { getWorkoutDetails } from '../../application/training/workout-history';
import type { Exercise, WorkoutSet } from '../../domain/model';
import { formatBackupDateTime } from '../backup/format';
import { Screen } from '../components/Screen';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { ConfirmSheet } from './ConfirmSheet';
import { EditSetSheet } from './EditSetSheet';
import { setText, UNKNOWN_EXERCISE } from './labels';
import { exercisePath, openedFromExercise, readBack, WORKOUT_HISTORY_PATH } from './paths';

/** Zakończony trening z poprawianiem serii (`/silownia/trening/historia/:id`) — US-10.8. */
export function PastWorkoutScreen() {
  const { id = '' } = useParams();
  const state: unknown = useLocation().state;
  const services = useServices();
  const toast = useToast();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<{ set: WorkoutSet; exercise: Exercise | undefined }>();
  const [confirming, setConfirming] = useState(false);
  // `null` = brak treningu; `undefined` = jeszcze wczytuję.
  const details = useLiveQuery(
    async () => (await getWorkoutDetails(services, id)) ?? null,
    [services, id],
  );

  const exerciseId = openedFromExercise(state);
  const backTo = exerciseId === undefined ? WORKOUT_HISTORY_PATH : exercisePath(exerciseId);
  const backState = exerciseId === undefined ? undefined : { back: readBack(state) };

  const remove = async () => {
    const result = await deleteFinishedWorkout(services, { workoutId: id });
    if (!result.ok) {
      setConfirming(false);
      toast.showError(result.error);
      return;
    }
    toast.show('Usunięto trening', 'success');
    void navigate(backTo, { state: backState, replace: true });
  };

  if (!details) {
    return (
      <Screen title="Trening" backTo={backTo} backState={backState}>
        {details === undefined ? (
          <p role="status" className="py-8 text-center text-neutral-500">
            Wczytuję trening…
          </p>
        ) : (
          <p className="py-8 text-center">Nie znaleziono treningu.</p>
        )}
      </Screen>
    );
  }

  return (
    <Screen title={details.workout.name} backTo={backTo} backState={backState}>
      <div className="flex flex-col gap-3 pb-24">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {formatBackupDateTime(details.workout.startedAt)}. Dotknij serii, żeby ją poprawić.
        </p>
        {details.groups.map(({ entryId, exercise, sets }) => {
          const name = exercise?.name ?? UNKNOWN_EXERCISE;
          return (
            <section
              key={entryId}
              className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm dark:bg-neutral-900"
            >
              <h2 className="font-semibold">{name}</h2>
              <ol aria-label={`Serie: ${name}`} className="flex flex-wrap gap-2">
                {sets.map((s, i) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      aria-label={`Popraw serię ${String(i + 1)}: ${setText(s)}`}
                      onClick={() => {
                        setEditing({ set: s, exercise });
                      }}
                      className="min-h-11 rounded-xl bg-emerald-50 px-3 text-sm font-semibold text-emerald-900 tabular-nums dark:bg-emerald-950 dark:text-emerald-200"
                    >
                      {setText(s)}
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setConfirming(true);
          }}
          className="min-h-12 font-semibold text-red-600 dark:text-red-400"
        >
          Usuń trening
        </button>
      </div>
      {editing && (
        <EditSetSheet
          set={editing.set}
          exercise={editing.exercise}
          onClose={() => {
            setEditing(undefined);
          }}
        />
      )}
      {confirming && (
        <ConfirmSheet
          title="Usunąć trening?"
          description="Znikną wszystkie jego serie, także z rekordów. Tego nie da się cofnąć."
          confirmLabel="Usuń"
          cancelLabel="Zostaw"
          onConfirm={remove}
          onClose={() => {
            setConfirming(false);
          }}
        />
      )}
    </Screen>
  );
}
