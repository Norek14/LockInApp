import { Info } from 'lucide-react';
import { Link } from 'react-router';
import type { Macros } from '../../domain/macros';
import type { MacroTargets } from '../../domain/model';
import { macroBalance, missingMeals, type MacroKey } from '../../domain/plan-balance';
import { plural } from '../../domain/shared/plural';
import { backState } from '../navigation/back-state';
import { TARGETS_PATH } from '../settings/paths';

const LABELS: Readonly<Record<MacroKey, string>> = {
  kcal: 'Kalorie',
  protein: 'Białko',
  carbs: 'Węglowodany',
  fat: 'Tłuszcz',
};
const unit = (key: MacroKey) => (key === 'kcal' ? 'kcal' : 'g');
const signed = (n: number) => (n > 0 ? `+${String(n)}` : n < 0 ? `−${String(-n)}` : '±0');

interface MacroBalanceCardProps {
  readonly daily: Macros;
  readonly portions: number;
  readonly targets: MacroTargets;
  readonly mealsPerDay: number;
  /** Adres planu (z tygodniem), do którego wraca ekran celów. */
  readonly planPath: string;
}

/** Średnie dzienne makro planu względem celu; odchylenie > 10% na bursztynowo (US-6.2). */
export function MacroBalanceCard({
  daily,
  portions,
  targets,
  mealsPerDay,
  planPath,
}: MacroBalanceCardProps) {
  const rows = macroBalance(daily, targets);
  const missing = missingMeals(portions, mealsPerDay);
  return (
    <section
      aria-label="Bilans makro"
      className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-neutral-900"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium text-neutral-500">Średnio dziennie względem celu</h2>
        <Link
          to={TARGETS_PATH}
          state={backState(planPath, '')}
          className="-my-2 py-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400"
        >
          Zmień cele
        </Link>
      </div>
      <ul className="flex flex-col gap-3">
        {rows.map((row) => {
          const value = Math.round(row.value);
          const diff = value - row.target;
          const ratio = row.target > 0 ? Math.min(1, row.value / row.target) : 1;
          return (
            <li key={row.key} aria-label={LABELS[row.key]} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">{LABELS[row.key]}</span>
                <span className="tabular-nums">
                  <span className="font-semibold">{value}</span>
                  <span className="text-neutral-500">
                    {' '}
                    / {row.target} {unit(row.key)}
                  </span>
                  <span
                    className={`ml-2 font-medium ${
                      row.onTarget
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {signed(diff)}
                  </span>
                </span>
              </div>
              <div
                role="meter"
                aria-label={`${LABELS[row.key]}: ${String(value)} z ${String(row.target)} ${unit(row.key)}`}
                aria-valuemin={0}
                aria-valuemax={row.target}
                aria-valuenow={value}
                className="h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
              >
                <div
                  className={`h-full rounded-full ${row.onTarget ? 'bg-emerald-600' : 'bg-amber-500'}`}
                  style={{ width: `${String(ratio * 100)}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      {missing > 0 && (
        <p className="flex gap-2 text-sm text-neutral-600 dark:text-neutral-400">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Brakuje ok. {missing} {plural(missing, 'posiłku', 'posiłków', 'posiłków')} do pełnego
          tygodnia ({mealsPerDay} dziennie).
        </p>
      )}
    </section>
  );
}
