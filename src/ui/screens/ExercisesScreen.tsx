import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Dumbbell, Plus } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { MUSCLES, type Exercise, type Muscle, type WorkoutSet } from '../../domain/model';
import { filterExercises, lastTopSet } from '../../domain/training';
import { formatWeight } from '../../domain/weight';
import { Chip, ChipBar } from '../components/Chip';
import { Screen } from '../components/Screen';
import { SearchField } from '../components/SearchField';
import { useServices } from '../services/services-context';
import { MUSCLE_LABELS } from '../training/labels';
import { backState, exercisePath, NEW_EXERCISE_PATH } from '../training/paths';

interface ExerciseRow extends Exercise {
  readonly last: WorkoutSet | undefined;
}

/** Katalog ćwiczeń z ostatnim wynikiem (US-10.3). */
export function ExercisesScreen() {
  const { exercises, workouts } = useServices();
  const { search } = useLocation();
  const rows = useLiveQuery(
    async () =>
      Promise.all(
        (await exercises.list()).map(async (exercise): Promise<ExerciseRow> => ({
          ...exercise,
          last: lastTopSet(await workouts.listSetsByExercise(exercise.id)),
        })),
      ),
    [exercises, workouts],
  );

  return (
    <Screen
      title="Ćwiczenia"
      action={
        <Link
          to={NEW_EXERCISE_PATH}
          state={backState(search)}
          aria-label="Dodaj ćwiczenie"
          className="-mr-2 flex size-11 items-center justify-center text-emerald-700 dark:text-emerald-400"
        >
          <Plus aria-hidden="true" className="size-7" />
        </Link>
      }
    >
      {rows === undefined ? (
        <p role="status" className="py-8 text-center text-neutral-500">
          Wczytuję ćwiczenia…
        </p>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <Dumbbell aria-hidden="true" className="size-12 text-neutral-400" />
          <p className="font-semibold">Brak ćwiczeń</p>
          <p className="max-w-xs text-sm text-neutral-600 dark:text-neutral-400">
            Dodaj ćwiczenia i maszyny, z których korzystasz. Możesz od razu podać ciężar, który
            pamiętasz.
          </p>
          <Link
            to={NEW_EXERCISE_PATH}
            className="flex min-h-11 items-center rounded-xl bg-emerald-600 px-5 font-semibold text-white active:bg-emerald-700"
          >
            Dodaj pierwsze
          </Link>
        </div>
      ) : (
        <ExerciseList rows={rows} />
      )}
    </Screen>
  );
}

function ExerciseList({ rows }: { readonly rows: readonly ExerciseRow[] }) {
  // Filtry w adresie: przetrwają przejście do edycji i powrót.
  const [params, setParams] = useSearchParams();
  const { search } = useLocation();
  const query = params.get('q') ?? '';
  const muscle = MUSCLES.find((m) => m === params.get('partia'));
  const update = (key: 'q' | 'partia', value: string | undefined) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  };

  const used = MUSCLES.filter((m) => rows.some((r) => r.muscle === m));
  const visible = filterExercises(rows, { query, ...(muscle && { muscle }) });
  const groups = MUSCLES.map((m) => ({
    muscle: m,
    rows: visible.filter((r) => r.muscle === m),
  })).filter((g) => g.rows.length > 0);

  return (
    <div className="flex flex-col gap-3">
      <SearchField
        value={query}
        label="Szukaj ćwiczenia"
        onChange={(value) => {
          update('q', value);
        }}
      />
      <ChipBar label="Partia">
        <Chip
          label="Wszystkie"
          active={muscle === undefined}
          onClick={() => {
            update('partia', undefined);
          }}
        />
        {used.map((m: Muscle) => (
          <Chip
            key={m}
            label={MUSCLE_LABELS[m]}
            active={muscle === m}
            onClick={() => {
              update('partia', muscle === m ? undefined : m);
            }}
          />
        ))}
      </ChipBar>
      {groups.length === 0 && (
        <p className="py-8 text-center text-neutral-600 dark:text-neutral-400">
          Brak ćwiczeń pasujących do wyszukiwania.
        </p>
      )}
      {groups.map((group) => (
        <section key={group.muscle}>
          <h2 className="mb-2 text-sm font-semibold tracking-wide text-neutral-500 uppercase">
            {MUSCLE_LABELS[group.muscle]}
          </h2>
          <ul
            aria-label={MUSCLE_LABELS[group.muscle]}
            className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
          >
            {group.rows.map((row) => (
              <li key={row.id}>
                <Link
                  to={exercisePath(row.id)}
                  state={backState(search)}
                  className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-neutral-100 dark:active:bg-neutral-800"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium">{row.name}</span>
                    {row.note !== undefined && (
                      <span className="truncate text-sm text-neutral-500">{row.note}</span>
                    )}
                  </span>
                  {row.last && (
                    <span className="shrink-0 text-sm font-semibold tabular-nums">
                      {formatWeight(row.last.weight)} × {row.last.reps}
                    </span>
                  )}
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutral-400" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
