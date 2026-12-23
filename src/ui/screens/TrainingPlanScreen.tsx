import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUp, ChartNoAxesColumn, ClipboardList, Pencil, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { moveTemplateUp } from '../../application/training/workout-template';
import type { Id, WorkoutTemplate } from '../../domain/model';
import { Screen } from '../components/Screen';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { targetText } from '../training/labels';
import { PlanFileButton } from '../training/PlanFileButton';
import { BALANCE_PATH, NEW_TEMPLATE_PATH, templatePath } from '../training/paths';

/** Stałe treningi w kolejności planu (US-10.4). */
export function TrainingPlanScreen() {
  const services = useServices();
  const toast = useToast();
  const data = useLiveQuery(async () => {
    const [templates, exercises] = await Promise.all([
      services.workoutTemplates.list(),
      services.exercises.list({ includeArchived: true }),
    ]);
    return { templates, names: new Map(exercises.map((e) => [e.id, e.name])) };
  }, [services]);

  const moveUp = async (templateId: Id) => {
    const result = await moveTemplateUp(services, { templateId });
    if (!result.ok) toast.showError(result.error);
  };

  return (
    <Screen
      title="Plan treningowy"
      action={
        <Link
          to={NEW_TEMPLATE_PATH}
          aria-label="Dodaj trening"
          className="-mr-2 flex size-11 items-center justify-center text-emerald-700 dark:text-emerald-400"
        >
          <Plus aria-hidden="true" className="size-7" />
        </Link>
      }
    >
      <Link
        to={BALANCE_PATH}
        className="mb-3 flex min-h-11 items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400"
      >
        <ChartNoAxesColumn aria-hidden="true" className="size-5" />
        Bilans partii w tygodniu
      </Link>
      {data === undefined ? (
        <p role="status" className="py-8 text-center text-neutral-500">
          Wczytuję plan…
        </p>
      ) : data.templates.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <ClipboardList aria-hidden="true" className="size-12 text-neutral-400" />
          <p className="font-semibold">Plan jest pusty</p>
          <p className="max-w-xs text-sm text-neutral-600 dark:text-neutral-400">
            Ułóż stałe treningi, np. „Góra A” i „Dół A”, z liczbą serii i powtórzeń.
          </p>
          <Link
            to={NEW_TEMPLATE_PATH}
            className="flex min-h-11 items-center rounded-xl bg-emerald-600 px-5 font-semibold text-white active:bg-emerald-700"
          >
            Ułóż pierwszy
          </Link>
        </div>
      ) : (
        <ul aria-label="Treningi w planie" className="flex flex-col gap-4">
          {data.templates.map((template, index) => (
            <TemplateCard
              key={template.id}
              template={template}
              names={data.names}
              onMoveUp={index === 0 ? undefined : () => void moveUp(template.id)}
            />
          ))}
        </ul>
      )}
      <PlanFileButton />
    </Screen>
  );
}

function TemplateCard({
  template,
  names,
  onMoveUp,
}: {
  readonly template: WorkoutTemplate;
  readonly names: ReadonlyMap<Id, string>;
  readonly onMoveUp: (() => void) | undefined;
}) {
  const button =
    'flex size-11 shrink-0 items-center justify-center text-emerald-700 dark:text-emerald-400';
  return (
    <li className="rounded-2xl bg-white p-4 pt-2 shadow-sm dark:bg-neutral-900">
      <div className="flex items-center">
        <h2 className="flex-1 text-lg font-semibold">{template.name}</h2>
        {onMoveUp && (
          <button
            type="button"
            aria-label={`Przesuń wyżej: ${template.name}`}
            onClick={onMoveUp}
            className={button}
          >
            <ArrowUp aria-hidden="true" className="size-5" />
          </button>
        )}
        <Link
          to={templatePath(template.id)}
          aria-label={`Edytuj: ${template.name}`}
          className={`-mr-2 ${button}`}
        >
          <Pencil aria-hidden="true" className="size-5" />
        </Link>
      </div>
      <ol className="flex flex-col gap-1 text-sm">
        {template.exercises.map((e) => (
          <li key={e.id} className="flex justify-between gap-3">
            <span>{names.get(e.exerciseId) ?? 'Nieznane ćwiczenie'}</span>
            <span className="shrink-0 text-neutral-500 tabular-nums">{targetText(e.target)}</span>
          </li>
        ))}
      </ol>
    </li>
  );
}
