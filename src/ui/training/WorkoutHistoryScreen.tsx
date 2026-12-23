import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import {
  listTrainingHistory,
  type TrainingHistory,
} from '../../application/training/workout-history';
import { plural } from '../../domain/shared/plural';
import { formatBackupDate } from '../backup/format';
import { Screen } from '../components/Screen';
import { useServices } from '../services/services-context';
import { ACTIVITY_LABELS, setsText } from './labels';
import { activityPath, pastWorkoutPath, WORKOUT_PATH } from './paths';

const PAGE_SIZE = 20;

/** Treningi, koszykówka i tlen od najnowszego (`/silownia/trening/historia`) — US-10.8, US-10.13. */
export function WorkoutHistoryScreen() {
  const services = useServices();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const history = useLiveQuery(() => listTrainingHistory(services, { limit }), [services, limit]);

  return (
    <Screen title="Historia treningów" backTo={WORKOUT_PATH}>
      {history === undefined ? (
        <p role="status" className="py-8 text-center text-neutral-500">
          Wczytuję historię…
        </p>
      ) : history.total === 0 ? (
        <p className="py-8 text-center text-neutral-600 dark:text-neutral-400">
          Nie masz jeszcze zakończonych treningów ani aktywności.
        </p>
      ) : (
        <div className="flex flex-col gap-3 pb-24">
          <ul
            aria-label="Zakończone treningi"
            className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
          >
            {history.items.map((item) => (
              <HistoryRow
                key={item.type === 'workout' ? item.workout.id : item.activity.id}
                item={item}
              />
            ))}
          </ul>
          {history.total > history.items.length && (
            <button
              type="button"
              onClick={() => {
                setLimit((current) => current + PAGE_SIZE);
              }}
              className="min-h-12 rounded-xl border border-neutral-300 font-semibold text-emerald-700 dark:border-neutral-700 dark:text-emerald-400"
            >
              Pokaż starsze ({history.total - history.items.length})
            </button>
          )}
        </div>
      )}
    </Screen>
  );
}

function HistoryRow({ item }: { readonly item: TrainingHistory['items'][number] }) {
  const row =
    item.type === 'workout'
      ? {
          to: pastWorkoutPath(item.workout.id),
          title: item.workout.name,
          details: `${String(item.exerciseCount)} ${plural(item.exerciseCount, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')} · ${setsText(item.setCount)}`,
          date: formatBackupDate(item.workout.startedAt),
        }
      : {
          to: activityPath(item.activity.id),
          title: ACTIVITY_LABELS[item.activity.kind],
          details: [`${String(item.activity.minutes)} min`, item.activity.note]
            .filter((part) => part !== undefined)
            .join(' · '),
          // Południe UTC to ten sam dzień w Polsce.
          date: formatBackupDate(Date.parse(`${item.activity.date}T12:00:00Z`)),
        };
  return (
    <li>
      <Link
        to={row.to}
        className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-neutral-100 dark:active:bg-neutral-800"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{row.title}</span>
          <span className="truncate text-sm text-neutral-500">{row.details}</span>
        </span>
        <span className="shrink-0 text-sm tabular-nums">{row.date}</span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutral-400" />
      </Link>
    </li>
  );
}
