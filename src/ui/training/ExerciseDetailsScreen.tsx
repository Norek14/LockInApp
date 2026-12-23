import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Pencil } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import {
  getExerciseHistory,
  type ExerciseHistory,
} from '../../application/training/workout-history';
import type { Id } from '../../domain/model';
import type { ExerciseRecords } from '../../domain/training';
import { formatWeight } from '../../domain/weight';
import { formatBackupDate } from '../backup/format';
import { Screen } from '../components/Screen';
import { useServices } from '../services/services-context';
import { MUSCLE_LABELS, setsByWeightText, setText } from './labels';
import { editExercisePath, fromExerciseState, pastWorkoutPath, readBack } from './paths';

const SESSIONS_PAGE = 20;
const TOP_WEIGHTS = 5;
const MORE_BUTTON =
  'min-h-12 rounded-xl border border-neutral-300 font-semibold text-emerald-700 dark:border-neutral-700 dark:text-emerald-400';
const HEADING = 'text-sm font-semibold tracking-wide text-neutral-500 uppercase';
const LIST =
  'divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900';

/** Rekordy i serie ćwiczenia od najnowszego treningu (`/silownia/cwiczenia/:id`) — US-10.8. */
export function ExerciseDetailsScreen() {
  const { id = '' } = useParams();
  const back = readBack(useLocation().state);
  const services = useServices();
  // `null` = brak ćwiczenia; `undefined` = jeszcze wczytuję.
  const data = useLiveQuery(async () => {
    const exercise = await services.exercises.getById(id);
    return exercise ? { exercise, history: await getExerciseHistory(services, id) } : null;
  }, [services, id]);

  if (!data) {
    return (
      <Screen title="Ćwiczenie" backTo={back}>
        {data === undefined ? (
          <p role="status" className="py-8 text-center text-neutral-500">
            Wczytuję ćwiczenie…
          </p>
        ) : (
          <p className="py-8 text-center">Nie znaleziono ćwiczenia.</p>
        )}
      </Screen>
    );
  }

  const { exercise, history } = data;
  return (
    <Screen
      title={exercise.name}
      backTo={back}
      action={
        <Link
          to={editExercisePath(id)}
          state={{ back }}
          aria-label="Edytuj ćwiczenie"
          className="-mr-2 flex size-11 shrink-0 items-center justify-center text-emerald-700 dark:text-emerald-400"
        >
          <Pencil aria-hidden="true" className="size-6" />
        </Link>
      }
    >
      <div className="flex flex-col gap-6 pb-24">
        <div className="flex flex-col gap-1 text-sm text-neutral-600 dark:text-neutral-400">
          <p>{MUSCLE_LABELS[exercise.muscle]}</p>
          {exercise.note !== undefined && <p>{exercise.note}</p>}
        </div>
        {history.records ? (
          <>
            <Records records={history.records} />
            <Sessions exerciseId={id} sessions={history.sessions} back={back} />
          </>
        ) : (
          <p className="py-8 text-center text-neutral-600 dark:text-neutral-400">
            Brak wyników. Pojawią się po pierwszym zakończonym treningu z tym ćwiczeniem.
          </p>
        )}
      </div>
    </Screen>
  );
}

function Records({ records: { heaviest, bestByWeight } }: { readonly records: ExerciseRecords }) {
  const [all, setAll] = useState(false);
  const visible = all ? bestByWeight : bestByWeight.slice(0, TOP_WEIGHTS);
  return (
    <section aria-labelledby="records-heading" className="flex flex-col gap-2">
      <h2 id="records-heading" className={HEADING}>
        Rekordy
      </h2>
      <div className="rounded-2xl bg-white p-4 shadow-sm dark:bg-neutral-900">
        <p className="text-sm text-neutral-500">Największy ciężar</p>
        <p className="text-2xl font-bold tabular-nums">{setText(heaviest)}</p>
        <p className="text-sm text-neutral-500">{formatBackupDate(heaviest.createdAt)}</p>
      </div>
      {bestByWeight.length > 1 && (
        <>
          <h3 className="pt-2 text-sm text-neutral-600 dark:text-neutral-400">
            Najwięcej powtórzeń przy ciężarze
          </h3>
          <ul aria-label="Najwięcej powtórzeń przy ciężarze" className={LIST}>
            {visible.map((s) => (
              <li key={s.weight} className="flex min-h-11 items-center gap-3 px-4 tabular-nums">
                <span className="flex-1">{formatWeight(s.weight)}</span>
                <span className="font-semibold">{s.reps} powt.</span>
                <span className="text-sm text-neutral-500">{formatBackupDate(s.createdAt)}</span>
              </li>
            ))}
          </ul>
          {bestByWeight.length > visible.length && (
            <button
              type="button"
              onClick={() => {
                setAll(true);
              }}
              className={MORE_BUTTON}
            >
              Pokaż lżejsze ({bestByWeight.length - visible.length})
            </button>
          )}
        </>
      )}
    </section>
  );
}

function Sessions({
  exerciseId,
  sessions,
  back,
}: {
  readonly exerciseId: Id;
  readonly sessions: ExerciseHistory['sessions'];
  readonly back: string;
}) {
  const [limit, setLimit] = useState(SESSIONS_PAGE);
  return (
    <section aria-labelledby="sessions-heading" className="flex flex-col gap-2">
      <h2 id="sessions-heading" className={HEADING}>
        Historia
      </h2>
      <ul aria-labelledby="sessions-heading" className={LIST}>
        {sessions.slice(0, limit).map(({ workout, sets }) => (
          <li key={workout.id}>
            <Link
              to={pastWorkoutPath(workout.id)}
              state={fromExerciseState(exerciseId, back)}
              className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-neutral-100 dark:active:bg-neutral-800"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium tabular-nums">{setsByWeightText(sets)}</span>
                <span className="text-sm text-neutral-500">
                  {formatBackupDate(workout.startedAt)} · {workout.name}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutral-400" />
            </Link>
          </li>
        ))}
      </ul>
      {sessions.length > limit && (
        <button
          type="button"
          onClick={() => {
            setLimit((current) => current + SESSIONS_PAGE);
          }}
          className={MORE_BUTTON}
        >
          Pokaż starsze ({sessions.length - limit})
        </button>
      )}
    </section>
  );
}
