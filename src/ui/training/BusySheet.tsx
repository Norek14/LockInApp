import { useLiveQuery } from 'dexie-react-hooks';
import { Clock } from 'lucide-react';
import { listAlternatives } from '../../application/training/swap-exercise';
import type { Exercise, Id } from '../../domain/model';
import { formatWeight } from '../../domain/weight';
import { BottomSheet } from '../components/BottomSheet';
import { useServices } from '../services/services-context';

interface BusySheetProps {
  readonly workoutId: Id;
  readonly entryId: Id;
  readonly name: string;
  /** `undefined`, gdy ćwiczenie i tak jest ostatnie. */
  readonly onPostpone: (() => void) | undefined;
  readonly onSwap: (exercise: Exercise) => void;
  readonly onBrowse: () => void;
  readonly onClose: () => void;
}

/** „Zajęte” (US-10.6): zrób później albo zamień na ćwiczenie z tym samym ruchem. */
export function BusySheet({
  workoutId,
  entryId,
  name,
  onPostpone,
  onSwap,
  onBrowse,
  onClose,
}: BusySheetProps) {
  const services = useServices();
  const alternatives = useLiveQuery(
    () => listAlternatives(services, { workoutId, entryId }),
    [services, workoutId, entryId],
  );
  return (
    <BottomSheet
      title={`Zajęte: ${name}`}
      description="Zmiana dotyczy tylko tego treningu, plan zostaje."
      onClose={onClose}
    >
      {onPostpone && (
        <button
          type="button"
          onClick={onPostpone}
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 font-semibold text-white active:bg-emerald-700"
        >
          <Clock aria-hidden="true" className="size-5" />
          Zrób później
        </button>
      )}
      {alternatives !== undefined &&
        (alternatives.length === 0 ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Nie masz w katalogu innego ćwiczenia z tym samym ruchem.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-neutral-500 uppercase">Zamień na</h3>
            <ul
              aria-label="Zamienniki"
              className="max-h-[40dvh] divide-y divide-neutral-100 overflow-y-auto rounded-2xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800"
            >
              {alternatives.map(({ exercise, last }) => (
                <li key={exercise.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSwap(exercise);
                    }}
                    className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left active:bg-neutral-100 dark:active:bg-neutral-800"
                  >
                    <span className="font-medium">{exercise.name}</span>
                    {last && (
                      <span className="shrink-0 text-sm text-neutral-500 tabular-nums">
                        {formatWeight(last.weight)} × {last.reps}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      <button
        type="button"
        onClick={onBrowse}
        className="min-h-12 font-semibold text-emerald-700 dark:text-emerald-400"
      >
        Wybierz z całego katalogu
      </button>
    </BottomSheet>
  );
}
