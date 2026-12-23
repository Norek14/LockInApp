import { useLiveQuery } from 'dexie-react-hooks';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { getWeeklyBalance } from '../../application/training/weekly-balance';
import type { MuscleBalance } from '../../domain/training';
import { addWeeks, weekStart } from '../../domain/week';
import { Chip, ChipBar } from '../components/Chip';
import { Screen } from '../components/Screen';
import { useServices } from '../services/services-context';
import { ACTIVITY_LABELS, MUSCLE_LABELS, setsText } from './labels';
import { TRAINING_PLAN_PATH } from './paths';

/** Serie na partię w tygodniu: wykonane i z planu (`/silownia/plan/bilans`) — US-10.9. */
export function MuscleBalanceScreen() {
  const services = useServices();
  const [previous, setPrevious] = useState(false);
  const balance = useLiveQuery(() => {
    const current = weekStart(services.clock.now());
    return getWeeklyBalance(services, previous ? addWeeks(current, -1) : current);
  }, [services, previous]);

  return (
    <Screen title="Bilans partii" backTo={TRAINING_PLAN_PATH}>
      <div className="flex flex-col gap-3 pb-24">
        <ChipBar label="Tydzień">
          <Chip
            label="Ten tydzień"
            active={!previous}
            onClick={() => {
              setPrevious(false);
            }}
          />
          <Chip
            label="Poprzedni"
            active={previous}
            onClick={() => {
              setPrevious(true);
            }}
          />
        </ChipBar>
        {balance === undefined ? (
          <p role="status" className="py-8 text-center text-neutral-500">
            Liczę serie…
          </p>
        ) : (
          <>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {balance.templateCount === 0
                ? 'Nie masz jeszcze planu, więc widać tylko wykonane serie.'
                : 'Plan zakłada każdy trening raz w tygodniu.'}{' '}
              Seria liczy się do głównej partii ćwiczenia.
            </p>
            <ul
              aria-label="Serie na partię"
              className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
            >
              {balance.muscles.map((m) => (
                <MuscleRow key={m.muscle} balance={m} weekOver={previous} />
              ))}
            </ul>
            <h2 className="pt-3 text-sm font-semibold tracking-wide text-neutral-500 uppercase">
              Koszykówka i tlen
            </h2>
            {balance.activities.length === 0 ? (
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {previous
                  ? 'Brak aktywności w poprzednim tygodniu.'
                  : 'Brak aktywności w tym tygodniu.'}
              </p>
            ) : (
              <ul
                aria-label="Koszykówka i tlen"
                className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
              >
                {balance.activities.map(({ kind, minutes }) => (
                  <li key={kind} className="flex min-h-12 items-center gap-3 px-4 py-2">
                    <span className="flex-1 font-medium">{ACTIVITY_LABELS[kind]}</span>
                    <span className="text-sm tabular-nums">{minutes} min</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </Screen>
  );
}

/** W trwającym tygodniu zaplanowana partia jeszcze czeka, więc wyróżniamy tylko brak w planie. */
function MuscleRow({
  balance: { muscle, planned, done },
  weekOver,
}: {
  readonly balance: MuscleBalance;
  readonly weekOver: boolean;
}) {
  const neglected = done === 0 && (planned === 0 || weekOver);
  return (
    <li
      className={`flex min-h-12 items-center gap-3 px-4 py-2 ${
        neglected ? 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200' : ''
      }`}
    >
      <span className="flex-1 font-medium">{MUSCLE_LABELS[muscle]}</span>
      {neglected && <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />}
      <span className="text-sm tabular-nums">
        {planned > 0
          ? `${String(done)} z ${String(planned)} serii`
          : done > 0
            ? `${setsText(done)} poza planem`
            : 'Brak serii'}
      </span>
    </li>
  );
}
