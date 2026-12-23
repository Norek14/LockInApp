import { ClipboardList, History, Timer } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { startWorkout } from '../../application/training/workout';
import type { Id, WorkoutTemplate } from '../../domain/model';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { NEW_ACTIVITY_PATH, NEW_TEMPLATE_PATH, WORKOUT_HISTORY_PATH } from './paths';

/** Wybór treningu: następny w kolejności planu wyróżniony, pozostałe pod nim (US-10.5). */
export function StartWorkout({
  templates,
  next,
}: {
  readonly templates: readonly WorkoutTemplate[];
  readonly next: WorkoutTemplate | undefined;
}) {
  const services = useServices();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const start = async (templateId?: Id) => {
    setBusy(true);
    const result = await startWorkout(services, templateId === undefined ? {} : { templateId });
    setBusy(false);
    if (!result.ok) toast.showError(result.error);
  };

  const others = templates.filter((t) => t.id !== next?.id);
  const secondary =
    'min-h-12 rounded-xl border border-neutral-300 px-4 font-semibold text-emerald-700 active:bg-neutral-100 disabled:opacity-60 dark:border-neutral-700 dark:text-emerald-400 dark:active:bg-neutral-800';
  return (
    <div className="flex flex-col gap-6">
      {next ? (
        <section className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-neutral-900">
          <p className="text-sm text-neutral-500">Następny w planie</p>
          <h2 className="text-2xl font-bold">{next.name}</h2>
          <button
            type="button"
            disabled={busy}
            onClick={() => void start(next.id)}
            className="min-h-14 rounded-xl bg-emerald-600 text-lg font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
          >
            Zacznij trening
          </button>
        </section>
      ) : (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <ClipboardList aria-hidden="true" className="size-12 text-neutral-400" />
          <p className="max-w-xs text-sm text-neutral-600 dark:text-neutral-400">
            Nie masz jeszcze planu. Ułóż stały trening albo zacznij bez planu i dodawaj ćwiczenia na
            bieżąco.
          </p>
          <Link
            to={NEW_TEMPLATE_PATH}
            className="flex min-h-11 items-center rounded-xl bg-emerald-600 px-5 font-semibold text-white active:bg-emerald-700"
          >
            Ułóż trening
          </Link>
        </div>
      )}
      {others.length > 0 && (
        <section aria-labelledby="other-workouts" className="flex flex-col gap-2">
          <h2 id="other-workouts" className="text-sm font-semibold text-neutral-500 uppercase">
            Inny trening
          </h2>
          {others.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={busy}
              onClick={() => void start(t.id)}
              className={secondary}
            >
              {t.name}
            </button>
          ))}
        </section>
      )}
      <button type="button" disabled={busy} onClick={() => void start()} className={secondary}>
        Zacznij bez planu
      </button>
      <Link
        to={NEW_ACTIVITY_PATH}
        className="flex min-h-11 items-center justify-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400"
      >
        <Timer aria-hidden="true" className="size-5" />
        Dodaj koszykówkę lub tlen
      </Link>
      <Link
        to={WORKOUT_HISTORY_PATH}
        className="flex min-h-11 items-center justify-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400"
      >
        <History aria-hidden="true" className="size-5" />
        Historia treningów
      </Link>
    </div>
  );
}
