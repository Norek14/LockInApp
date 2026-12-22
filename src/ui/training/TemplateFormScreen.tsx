import { useLiveQuery } from 'dexie-react-hooks';
import { Archive, ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  archiveTemplate,
  DEFAULT_TARGET,
  MAX_TARGET_REPS,
  MAX_TARGET_SETS,
  restoreTemplate,
  saveTemplate,
  TEMPLATE_NAME_MAX_LENGTH,
} from '../../application/training/workout-template';
import type { Exercise, ExerciseTarget, Id, WorkoutTemplate } from '../../domain/model';
import { Field } from '../components/Field';
import { Screen } from '../components/Screen';
import { Stepper } from '../components/Stepper';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { useUndoToast } from '../toast/useUndoToast';
import { ExercisePicker } from './ExercisePicker';
import { TRAINING_PLAN_PATH } from './paths';

/** Nowy (`/silownia/plan/nowy`) i edytowany (`/silownia/plan/:id`) stały trening — US-10.4. */
export function TemplateFormScreen() {
  const { id } = useParams();
  const services = useServices();
  const data = useLiveQuery(async () => {
    const template = id === undefined ? undefined : await services.workoutTemplates.getById(id);
    return { template, exercises: await services.exercises.list({ includeArchived: true }) };
  }, [services, id]);
  const title = id === undefined ? 'Nowy trening' : 'Edycja treningu';

  return (
    <Screen title={title} backTo={TRAINING_PLAN_PATH}>
      {data === undefined ? (
        <p role="status" className="py-8 text-center text-neutral-500">
          Wczytuję trening…
        </p>
      ) : id !== undefined && !data.template ? (
        <>
          <p className="py-8 text-center">Nie znaleziono treningu.</p>
          <Link
            to={TRAINING_PLAN_PATH}
            className="block text-center font-semibold text-emerald-700"
          >
            Wróć do planu
          </Link>
        </>
      ) : (
        <TemplateForm key={id ?? 'new'} template={data.template} exercises={data.exercises} />
      )}
    </Screen>
  );
}

interface DraftRow {
  readonly exerciseId: Id;
  readonly target: ExerciseTarget;
}

function TemplateForm({
  template,
  exercises,
}: {
  readonly template: WorkoutTemplate | undefined;
  readonly exercises: readonly Exercise[];
}) {
  const services = useServices();
  const toast = useToast();
  const showUndo = useUndoToast();
  const navigate = useNavigate();
  const [name, setName] = useState(template?.name ?? '');
  const [rows, setRows] = useState<readonly DraftRow[]>(template?.exercises ?? []);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const names = new Map(exercises.map((e) => [e.id, e.name]));

  const save = async () => {
    setBusy(true);
    const result = await saveTemplate(services, {
      ...(template && { id: template.id }),
      name,
      exercises: rows,
    });
    setBusy(false);
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    toast.show(`Zapisano: ${result.value.name}`, 'success');
    void navigate(TRAINING_PLAN_PATH);
  };

  const archive = async (current: WorkoutTemplate) => {
    setBusy(true);
    const result = await archiveTemplate(services, { templateId: current.id });
    setBusy(false);
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    showUndo(
      `Zarchiwizowano: ${current.name}`,
      () => restoreTemplate(services, { templateId: current.id }),
      `Przywrócono: ${current.name}`,
    );
    void navigate(TRAINING_PLAN_PATH);
  };

  const swap = (from: number, to: number) => {
    setRows((current) => {
      const a = current[from];
      const b = current[to];
      if (!a || !b) return current;
      return current.map((row, i) => (i === from ? b : i === to ? a : row));
    });
  };

  return (
    <>
      <form
        noValidate
        aria-label="Trening"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex flex-col gap-5 pb-24"
      >
        <Field label="Nazwa" error={undefined}>
          {(props) => (
            <input
              {...props}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
              }}
              maxLength={TEMPLATE_NAME_MAX_LENGTH}
              placeholder="np. Dół A"
              autoComplete="off"
              className="min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-base dark:border-neutral-700 dark:bg-neutral-900"
            />
          )}
        </Field>

        {rows.length > 0 && (
          <ol aria-label="Ćwiczenia w treningu" className="flex flex-col gap-3">
            {rows.map((row, index) => (
              <TemplateRow
                key={row.exerciseId}
                name={names.get(row.exerciseId) ?? 'Nieznane ćwiczenie'}
                target={row.target}
                onChange={(target) => {
                  setRows((current) => current.map((r, i) => (i === index ? { ...r, target } : r)));
                }}
                onRemove={() => {
                  setRows((current) => current.filter((_, i) => i !== index));
                }}
                onUp={
                  index === 0
                    ? undefined
                    : () => {
                        swap(index, index - 1);
                      }
                }
                onDown={
                  index === rows.length - 1
                    ? undefined
                    : () => {
                        swap(index, index + 1);
                      }
                }
              />
            ))}
          </ol>
        )}

        <button
          type="button"
          onClick={() => {
            setPicking(true);
          }}
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-emerald-600 font-semibold text-emerald-700 dark:text-emerald-400"
        >
          <Plus aria-hidden="true" className="size-5" />
          Dodaj ćwiczenie
        </button>
        <button
          type="submit"
          disabled={busy}
          className="min-h-12 rounded-xl bg-emerald-600 font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
        >
          Zapisz trening
        </button>
        {template && template.archivedAt === undefined && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void archive(template)}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-neutral-300 font-semibold text-neutral-700 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300"
          >
            <Archive aria-hidden="true" className="size-5" />
            Archiwizuj trening
          </button>
        )}
      </form>
      {/* Poza formularzem: okno ma własny formularz nowego ćwiczenia. */}
      {picking && (
        <ExercisePicker
          exercises={exercises.filter((e) => e.archivedAt === undefined)}
          selected={new Set(rows.map((r) => r.exerciseId))}
          onPick={(exercise) => {
            setRows((current) => [...current, { exerciseId: exercise.id, target: DEFAULT_TARGET }]);
            setPicking(false);
          }}
          onClose={() => {
            setPicking(false);
          }}
        />
      )}
    </>
  );
}

function TemplateRow({
  name,
  target,
  onChange,
  onRemove,
  onUp,
  onDown,
}: {
  readonly name: string;
  readonly target: ExerciseTarget;
  readonly onChange: (target: ExerciseTarget) => void;
  readonly onRemove: () => void;
  readonly onUp: (() => void) | undefined;
  readonly onDown: (() => void) | undefined;
}) {
  const button =
    'flex size-11 shrink-0 items-center justify-center text-neutral-600 disabled:text-neutral-300 dark:text-neutral-400 dark:disabled:text-neutral-700';
  const steppers = [
    { label: 'Serie', value: target.sets, max: MAX_TARGET_SETS, set: (sets: number) => ({ sets }) },
    {
      label: 'Powtórzenia od',
      value: target.repMin,
      max: MAX_TARGET_REPS,
      // Zakres nie może się odwrócić: druga granica idzie za pierwszą.
      set: (repMin: number) => ({ repMin, repMax: Math.max(repMin, target.repMax) }),
    },
    {
      label: 'Powtórzenia do',
      value: target.repMax,
      max: MAX_TARGET_REPS,
      set: (repMax: number) => ({ repMax, repMin: Math.min(repMax, target.repMin) }),
    },
  ];
  return (
    <li aria-label={name} className="rounded-2xl bg-white p-4 pt-2 shadow-sm dark:bg-neutral-900">
      <div className="flex items-center">
        <span className="min-w-0 flex-1 font-semibold">{name}</span>
        <button
          type="button"
          aria-label={`Wyżej: ${name}`}
          disabled={!onUp}
          onClick={onUp}
          className={button}
        >
          <ArrowUp aria-hidden="true" className="size-5" />
        </button>
        <button
          type="button"
          aria-label={`Niżej: ${name}`}
          disabled={!onDown}
          onClick={onDown}
          className={button}
        >
          <ArrowDown aria-hidden="true" className="size-5" />
        </button>
        <button
          type="button"
          aria-label={`Usuń: ${name}`}
          onClick={onRemove}
          className={`-mr-2 ${button}`}
        >
          <Trash2 aria-hidden="true" className="size-5" />
        </button>
      </div>
      {steppers.map(({ label, value, max, set }) => (
        <div key={label} className="flex items-center justify-between gap-3 py-1">
          <span className="text-sm text-neutral-600 dark:text-neutral-400">{label}</span>
          <Stepper
            value={value}
            min={1}
            max={max}
            label={`${label}: ${name}`}
            decrementLabel={`Mniej – ${label.toLocaleLowerCase('pl')}`}
            incrementLabel={`Więcej – ${label.toLocaleLowerCase('pl')}`}
            onChange={(next) => {
              onChange({ ...target, ...set(next) });
            }}
          />
        </div>
      ))}
    </li>
  );
}
