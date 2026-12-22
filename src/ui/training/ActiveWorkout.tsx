import { Check, ChevronDown, Plus } from 'lucide-react';
import { useState } from 'react';
import {
  postponeWorkoutExercise,
  swapWorkoutExercise,
} from '../../application/training/swap-exercise';
import {
  addSet,
  addWorkoutExercise,
  deleteSet,
  discardWorkout,
  finishWorkout,
  removeWorkoutExercise,
  updateSet,
  type SetValues,
} from '../../application/training/workout';
import type { Exercise, Id, WorkoutEntry, WorkoutSet } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { plural } from '../../domain/shared/plural';
import type { Result } from '../../domain/shared/result';
import { lastTopSet, suggestSet } from '../../domain/training';
import { formatWeight } from '../../domain/weight';
import { BottomSheet } from '../components/BottomSheet';
import { useKeepScreenOn } from '../recipes/useKeepScreenOn';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { BusySheet } from './BusySheet';
import { ExercisePicker } from './ExercisePicker';
import { repRangeText } from './labels';
import { SetEditor } from './SetEditor';
import type { ActiveWorkoutData } from './useWorkout';

const DEFAULT_WEIGHT_STEP = 2500;
const DEFAULT_REPS = 10;

const setText = (s: SetValues) => `${formatWeight(s.weight)} × ${String(s.reps)}`;
/** „30 kg × 12 · 50 kg × 12, 10, 9” — kolejne serie z tym samym ciężarem razem. */
function setsByWeightText(sets: readonly SetValues[]): string {
  const groups: { weight: number; reps: number[] }[] = [];
  for (const { weight, reps } of sets) {
    const current = groups.at(-1);
    if (current?.weight === weight) current.reps.push(reps);
    else groups.push({ weight, reps: [reps] });
  }
  return groups.map((g) => `${formatWeight(g.weight)} × ${g.reps.join(', ')}`).join(' · ');
}

const setsText = (n: number) => `${String(n)} ${plural(n, 'seria', 'serie', 'serii')}`;

/** Trening w toku: jedno rozwinięte ćwiczenie, serie zapisywane od razu do bazy (US-10.5). */
export function ActiveWorkout({ data }: { readonly data: ActiveWorkoutData }) {
  const { workout, sets, exercises, previous } = data;
  const workoutId = workout.id;
  const services = useServices();
  const toast = useToast();
  useKeepScreenOn();
  const [chosenId, setChosenId] = useState<Id | null>();
  /** Okno katalogu: nowe ćwiczenie w treningu albo zamiennik dla wskazanej pozycji. */
  const [picking, setPicking] = useState<{ readonly swapEntryId?: Id }>();
  const [busyEntry, setBusyEntry] = useState<WorkoutEntry>();
  const [editing, setEditing] = useState<WorkoutSet>();
  const [confirm, setConfirm] = useState<'finish' | 'discard'>();

  const byId = new Map(exercises.map((e) => [e.id, e]));
  const setsOf = (entry: WorkoutEntry) => sets.filter((s) => s.entryId === entry.id);
  const isDone = (entry: WorkoutEntry) => setsOf(entry).length >= (entry.target?.sets ?? 1);
  // Bez wyboru (start, powrót do aplikacji) rozwijamy pierwsze niedokończone.
  const openId = chosenId === undefined ? workout.entries.find((e) => !isDone(e))?.id : chosenId;
  const planned = workout.entries.reduce((sum, e) => sum + (e.target?.sets ?? 0), 0);
  const missing = workout.entries.reduce(
    (sum, e) => sum + Math.max(0, (e.target?.sets ?? 0) - setsOf(e).length),
    0,
  );

  /** Pokazuje błąd; `true`, gdy się udało. */
  const report = <T,>(result: Result<T, DomainError>): result is { ok: true; value: T } => {
    if (!result.ok) toast.showError(result.error);
    return result.ok;
  };

  const finish = async () => {
    if (report(await finishWorkout(services, { workoutId }))) {
      toast.show(`Zapisano trening: ${setsText(sets.length)}`, 'success');
    }
    setConfirm(undefined);
  };

  const pick = async (exercise: Exercise) => {
    const entryId = picking?.swapEntryId;
    setPicking(undefined);
    if (entryId !== undefined) {
      await swap(entryId, exercise);
      return;
    }
    const result = await addWorkoutExercise(services, { workoutId, exerciseId: exercise.id });
    if (report(result)) setChosenId(result.value.id);
  };

  const swap = async (entryId: Id, exercise: Exercise) => {
    setBusyEntry(undefined);
    const result = await swapWorkoutExercise(services, {
      workoutId,
      entryId,
      exerciseId: exercise.id,
    });
    if (report(result)) setChosenId(result.value.id);
  };

  const postpone = async (entryId: Id) => {
    setBusyEntry(undefined);
    // Bez wyboru rozwinie się następne niedokończone ćwiczenie.
    if (report(await postponeWorkoutExercise(services, { workoutId, entryId }))) {
      setChosenId(undefined);
    }
  };

  return (
    <div className="flex flex-col gap-3 pb-24">
      <p className="text-sm text-neutral-500 tabular-nums">
        {planned > 0
          ? `Zapisane serie: ${String(sets.length)}, w planie ${String(planned)}`
          : `Zapisane serie: ${String(sets.length)}`}
      </p>
      <ol aria-label="Ćwiczenia w treningu" className="flex flex-col gap-3">
        {workout.entries.map((entry) => (
          <EntryCard
            key={entry.id}
            entry={entry}
            exercise={byId.get(entry.exerciseId)}
            replaces={
              entry.replacesExerciseId === undefined
                ? undefined
                : byId.get(entry.replacesExerciseId)?.name
            }
            sets={setsOf(entry)}
            previous={previous.get(entry.exerciseId) ?? []}
            done={isDone(entry)}
            open={openId === entry.id}
            onToggle={() => {
              setChosenId(openId === entry.id ? null : entry.id);
            }}
            onAdd={async (values) => {
              // Zostajemy przy tym ćwiczeniu także po ostatniej zaplanowanej serii.
              setChosenId(entry.id);
              report(await addSet(services, { workoutId, entryId: entry.id, ...values }));
            }}
            onEdit={setEditing}
            onBusy={() => {
              setBusyEntry(entry);
            }}
            onRemove={async () => {
              report(await removeWorkoutExercise(services, { workoutId, entryId: entry.id }));
            }}
          />
        ))}
      </ol>
      <button
        type="button"
        onClick={() => {
          setPicking({});
        }}
        className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-emerald-600 font-semibold text-emerald-700 dark:text-emerald-400"
      >
        <Plus aria-hidden="true" className="size-5" />
        Dodaj ćwiczenie
      </button>
      <button
        type="button"
        onClick={() => {
          if (missing > 0 && sets.length > 0) setConfirm('finish');
          else void finish();
        }}
        className="min-h-12 rounded-xl bg-neutral-800 font-semibold text-white active:bg-neutral-900 dark:bg-neutral-200 dark:text-neutral-900"
      >
        Zakończ trening
      </button>
      <button
        type="button"
        onClick={() => {
          setConfirm('discard');
        }}
        className="min-h-12 font-semibold text-red-600 dark:text-red-400"
      >
        Porzuć trening
      </button>

      {picking && (
        <ExercisePicker
          exercises={exercises.filter((e) => e.archivedAt === undefined)}
          selected={new Set(workout.entries.map((e) => e.exerciseId))}
          onPick={(exercise) => void pick(exercise)}
          onClose={() => {
            setPicking(undefined);
          }}
        />
      )}
      {busyEntry && (
        <BusySheet
          workoutId={workoutId}
          entryId={busyEntry.id}
          name={byId.get(busyEntry.exerciseId)?.name ?? 'Nieznane ćwiczenie'}
          onPostpone={
            workout.entries.at(-1)?.id === busyEntry.id
              ? undefined
              : () => void postpone(busyEntry.id)
          }
          onSwap={(exercise) => void swap(busyEntry.id, exercise)}
          onBrowse={() => {
            setPicking({ swapEntryId: busyEntry.id });
            setBusyEntry(undefined);
          }}
          onClose={() => {
            setBusyEntry(undefined);
          }}
        />
      )}
      {editing && (
        <BottomSheet
          title="Popraw serię"
          description={byId.get(editing.exerciseId)?.name ?? 'Nieznane ćwiczenie'}
          onClose={() => {
            setEditing(undefined);
          }}
        >
          <SetEditor
            initial={editing}
            weightStep={byId.get(editing.exerciseId)?.weightStep ?? DEFAULT_WEIGHT_STEP}
            submitLabel="Zapisz zmianę"
            onSubmit={async (values) => {
              const ref = { workoutId, setId: editing.id };
              if (report(await updateSet(services, { ...ref, ...values }))) setEditing(undefined);
            }}
          />
          <button
            type="button"
            onClick={() => {
              void deleteSet(services, { workoutId, setId: editing.id }).then(report);
              setEditing(undefined);
            }}
            className="min-h-12 font-semibold text-red-600 dark:text-red-400"
          >
            Usuń serię
          </button>
        </BottomSheet>
      )}
      {confirm === 'finish' && (
        <ConfirmSheet
          title="Zakończyć trening?"
          description={`Do planu brakuje: ${setsText(missing)}. Zapisane serie zostają.`}
          confirmLabel="Zakończ"
          onConfirm={finish}
          onClose={() => {
            setConfirm(undefined);
          }}
        />
      )}
      {confirm === 'discard' && (
        <ConfirmSheet
          title="Porzucić trening?"
          description={
            sets.length === 0
              ? 'Nie ma w nim jeszcze żadnej serii.'
              : `Zapisane serie (${String(sets.length)}) zostaną usunięte. Tego nie da się cofnąć.`
          }
          confirmLabel="Porzuć"
          onConfirm={async () => {
            report(await discardWorkout(services, { workoutId }));
          }}
          onClose={() => {
            setConfirm(undefined);
          }}
        />
      )}
    </div>
  );
}

function EntryCard({
  entry,
  exercise,
  replaces,
  sets,
  previous,
  done,
  open,
  onToggle,
  onAdd,
  onEdit,
  onBusy,
  onRemove,
}: {
  readonly entry: WorkoutEntry;
  readonly exercise: Exercise | undefined;
  /** Nazwa ćwiczenia z planu, gdy to jest zamiennik. */
  readonly replaces: string | undefined;
  readonly sets: readonly WorkoutSet[];
  /** Serie z poprzedniego treningu z tym ćwiczeniem. */
  readonly previous: readonly WorkoutSet[];
  readonly done: boolean;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly onAdd: (values: SetValues) => Promise<void>;
  readonly onEdit: (set: WorkoutSet) => void;
  readonly onBusy: () => void;
  readonly onRemove: () => Promise<void>;
}) {
  const name = exercise?.name ?? 'Nieznane ćwiczenie';
  const progress = entry.target
    ? `${String(sets.length)} z ${String(entry.target.sets)} serii · ${repRangeText(entry.target)} powt.`
    : setsText(sets.length);
  const weightStep = exercise?.weightStep ?? DEFAULT_WEIGHT_STEP;
  const suggestion = entry.target && suggestSet(previous, entry.target, weightStep);
  const initial = sets.at(-1) ??
    suggestion ??
    lastTopSet(previous) ?? { weight: 0, reps: entry.target?.repMin ?? DEFAULT_REPS };
  return (
    <li aria-label={name} className="rounded-2xl bg-white shadow-sm dark:bg-neutral-900">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">{name}</span>
          <span className="text-sm text-neutral-500 tabular-nums">{progress}</span>
          {replaces !== undefined && (
            <span className="text-sm text-neutral-500">zamiast: {replaces}</span>
          )}
        </span>
        {done && (
          <Check aria-label="Zrobione" className="size-6 text-emerald-600 dark:text-emerald-400" />
        )}
        <ChevronDown
          aria-hidden="true"
          className={`size-5 text-neutral-400 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="flex flex-col gap-3 px-4 pb-4">
          {exercise?.note !== undefined && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
              {exercise.note}
            </p>
          )}
          {previous.length > 0 && (
            <div className="text-sm tabular-nums">
              <p className="text-neutral-600 dark:text-neutral-400">
                Ostatnio: {setsByWeightText(previous)}
              </p>
              {entry.target && suggestion && (
                <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {suggestion.increase
                    ? `Czas dołożyć: ${setText(suggestion)}`
                    : `Zostań przy ${formatWeight(suggestion.weight)}, aż zrobisz ${String(entry.target.sets)} × ${String(entry.target.repMax)}`}
                </p>
              )}
            </div>
          )}
          {sets.length > 0 && (
            <ol aria-label={`Serie: ${name}`} className="flex flex-wrap gap-2">
              {sets.map((s, i) => (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-label={`Popraw serię ${String(i + 1)}: ${setText(s)}`}
                    onClick={() => {
                      onEdit(s);
                    }}
                    className="min-h-11 rounded-xl bg-emerald-50 px-3 text-sm font-semibold text-emerald-900 tabular-nums dark:bg-emerald-950 dark:text-emerald-200"
                  >
                    {setText(s)}
                  </button>
                </li>
              ))}
            </ol>
          )}
          {/* Po zapisie edytor startuje od wartości ostatniej serii. */}
          <SetEditor
            key={sets.at(-1)?.id ?? entry.exerciseId}
            initial={initial}
            weightStep={weightStep}
            submitLabel={`Zapisz serię ${String(sets.length + 1)}`}
            onSubmit={onAdd}
          />
          {!done && (
            <button
              type="button"
              onClick={onBusy}
              className="min-h-12 rounded-xl border border-neutral-300 font-semibold text-emerald-700 active:bg-neutral-100 dark:border-neutral-700 dark:text-emerald-400 dark:active:bg-neutral-800"
            >
              Zajęte
            </button>
          )}
          {sets.length === 0 && (
            <button
              type="button"
              onClick={() => void onRemove()}
              className="min-h-11 text-sm font-semibold text-neutral-600 dark:text-neutral-400"
            >
              Pomiń to ćwiczenie
            </button>
          )}
        </div>
      )}
    </li>
  );
}

function ConfirmSheet({
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly onConfirm: () => Promise<void>;
  readonly onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <BottomSheet title={title} description={description} onClose={onClose}>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onConfirm();
          }}
          className="min-h-12 rounded-xl bg-neutral-800 font-semibold text-white disabled:opacity-60 dark:bg-neutral-200 dark:text-neutral-900"
        >
          {confirmLabel}
        </button>
        <button type="button" onClick={onClose} className="min-h-12 font-semibold">
          Wróć do treningu
        </button>
      </div>
    </BottomSheet>
  );
}
