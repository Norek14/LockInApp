import {
  CalendarDays,
  Check,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { MAX_PLAN_PORTIONS, setPlanItemPortions } from '../../application/plan/week-plan';
import type { IsoDate, RecipeCategory } from '../../domain/model';
import { weekMacros } from '../../domain/plan-balance';
import { roundMacros } from '../../domain/recipe-summary';
import { plural, portionsText } from '../../domain/shared/plural';
import { addWeeks, isIsoDate, mondayOf, weekStart } from '../../domain/week';
import { Screen } from '../components/Screen';
import { Stepper } from '../components/Stepper';
import { CookSheet } from '../plan/CookSheet';
import { formatWeekRange } from '../plan/format';
import { MacroBalanceCard } from '../plan/MacroBalanceCard';
import { usePlanTargets } from '../plan/usePlanTargets';
import { RecipePicker } from '../plan/RecipePicker';
import { useWeekPlan, type PlanEntry, type WeekPlanView } from '../plan/useWeekPlan';
import { formatNumber, RECIPE_CATEGORY_LABELS } from '../recipes/labels';
import { PLAN_PATH, recipePath } from '../recipes/paths';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';

const CATEGORY_ORDER = Object.keys(RECIPE_CATEGORY_LABELS) as RecipeCategory[];

/** Plan tygodnia w porcjach (US-6.1). Tydzień w adresie: `?tydzien=YYYY-MM-DD` (poniedziałek). */
export function PlanScreen() {
  const { clock } = useServices();
  const [params, setParams] = useSearchParams();
  const current = weekStart(clock.now());
  const requested = params.get('tydzien');
  const week = requested !== null && isIsoDate(requested) ? mondayOf(requested) : current;
  const view = useWeekPlan(week);

  const goTo = (next: IsoDate) => {
    setParams(next === current ? {} : { tydzien: next }, { replace: true });
  };

  return (
    <Screen title="Plan">
      <div className="flex flex-col gap-4">
        <nav aria-label="Tydzień" className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Poprzedni tydzień"
            onClick={() => {
              goTo(addWeeks(week, -1));
            }}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-emerald-700 active:bg-neutral-200 dark:text-emerald-400 dark:active:bg-neutral-800"
          >
            <ChevronLeft aria-hidden="true" className="size-6" />
          </button>
          <div className="flex flex-1 flex-col items-center text-center">
            <p aria-live="polite" className="font-semibold">
              {formatWeekRange(week)}
            </p>
            {week === current ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">Ten tydzień</p>
            ) : (
              <button
                type="button"
                onClick={() => {
                  goTo(current);
                }}
                className="flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400"
              >
                <CalendarDays aria-hidden="true" className="size-3.5" />
                Wróć do bieżącego tygodnia
              </button>
            )}
          </div>
          <button
            type="button"
            aria-label="Następny tydzień"
            onClick={() => {
              goTo(addWeeks(week, 1));
            }}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-emerald-700 active:bg-neutral-200 dark:text-emerald-400 dark:active:bg-neutral-800"
          >
            <ChevronRight aria-hidden="true" className="size-6" />
          </button>
        </nav>

        {view === undefined ? (
          <p role="status" className="py-8 text-center text-neutral-500">
            Wczytuję plan…
          </p>
        ) : (
          <WeekPlanContent key={view.plan.id} view={view} />
        )}
      </div>
    </Screen>
  );
}

function WeekPlanContent({ view }: { readonly view: WeekPlanView }) {
  const services = useServices();
  const toast = useToast();
  const { search } = useLocation();
  const [picking, setPicking] = useState(false);
  const [cooking, setCooking] = useState<string>();
  const { plan, entries } = view;
  const cookingEntry = entries.find((e) => e.item.recipeId === cooking);

  const setPortions = async (recipeId: string, portions: number) => {
    const result = await setPlanItemPortions(services, {
      weekPlanId: plan.id,
      recipeId,
      portions,
    });
    if (!result.ok) toast.showError(result.error);
    return result.ok;
  };

  const planned = new Set(entries.map((entry) => entry.item.recipeId));
  const { targets, mealsPerDay } = usePlanTargets();
  const week = weekMacros(
    entries.flatMap(({ item, summary }) =>
      summary ? [{ macros: summary.macros, portions: item.portions }] : [],
    ),
  );
  const totalPortions = entries.reduce((sum, entry) => sum + entry.item.portions, 0);
  const groups = CATEGORY_ORDER.map((category) => ({
    category,
    entries: entries
      .filter((entry) => entry.recipe?.category === category)
      .sort((a, b) => (a.recipe?.name ?? '').localeCompare(b.recipe?.name ?? '', 'pl')),
  })).filter((group) => group.entries.length > 0);
  const orphans = entries.filter((entry) => entry.recipe === undefined);

  const addButton = (
    <button
      type="button"
      onClick={() => {
        setPicking(true);
      }}
      className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 font-semibold text-white active:bg-emerald-700"
    >
      <Plus aria-hidden="true" className="size-5" />
      Dodaj przepis
    </button>
  );

  return (
    <>
      {entries.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <CalendarDays aria-hidden="true" className="size-12 text-neutral-400" />
          <p className="font-semibold">Plan na ten tydzień jest pusty</p>
          <p className="max-w-xs text-sm text-neutral-600 dark:text-neutral-400">
            Dodaj przepisy z liczbą porcji, które ugotujesz w tym tygodniu.
          </p>
          {addButton}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {entries.length} {plural(entries.length, 'przepis', 'przepisy', 'przepisów')} ·{' '}
            {portionsText(totalPortions)}
          </p>
          <MacroBalanceCard
            daily={week.daily}
            portions={totalPortions}
            targets={targets}
            mealsPerDay={mealsPerDay}
            planPath={PLAN_PATH + search}
          />
          {groups.map(({ category, entries: groupEntries }) => (
            <section key={category} aria-label={RECIPE_CATEGORY_LABELS[category]}>
              <h2 className="mb-2 text-sm font-semibold tracking-wide text-neutral-500 uppercase">
                {RECIPE_CATEGORY_LABELS[category]}
              </h2>
              <ul className="flex flex-col gap-2">
                {groupEntries.map((entry) => (
                  <PlanItemRow
                    key={entry.item.id}
                    entry={entry}
                    back={`/plan${search}`}
                    onPortions={(portions) => setPortions(entry.item.recipeId, portions)}
                    onCook={() => {
                      setCooking(entry.item.recipeId);
                    }}
                  />
                ))}
              </ul>
            </section>
          ))}
          {orphans.length > 0 && (
            <ul className="flex flex-col gap-2">
              {orphans.map((entry) => (
                <PlanItemRow
                  key={entry.item.id}
                  entry={entry}
                  back={`/plan${search}`}
                  onPortions={(portions) => setPortions(entry.item.recipeId, portions)}
                  onCook={() => {
                    setCooking(entry.item.recipeId);
                  }}
                />
              ))}
            </ul>
          )}
          {addButton}
        </div>
      )}

      {cookingEntry && (
        <CookSheet
          key={cookingEntry.item.id}
          weekPlanId={plan.id}
          entry={cookingEntry}
          onClose={() => {
            setCooking(undefined);
          }}
        />
      )}

      {picking && (
        <RecipePicker
          planned={planned}
          onClose={() => {
            setPicking(false);
          }}
          onPick={({ recipe }) => {
            setPicking(false);
            if (planned.has(recipe.id)) {
              toast.show(`${recipe.name} jest już w planie — zmień liczbę porcji`, 'info');
              return;
            }
            void setPortions(recipe.id, 1).then((added) => {
              if (added) toast.show(`Dodano do planu: ${recipe.name}`, 'success');
            });
          }}
        />
      )}
    </>
  );
}

function PlanItemRow({
  entry,
  back,
  onPortions,
  onCook,
}: {
  readonly entry: PlanEntry;
  readonly back: string;
  readonly onPortions: (portions: number) => Promise<boolean>;
  readonly onCook: () => void;
}) {
  const { item, recipe, summary } = entry;
  const name = recipe?.name ?? 'Usunięty przepis';
  const kcal = summary ? roundMacros(summary.macros).kcal : undefined;
  const protein = summary ? roundMacros(summary.macros).protein : undefined;
  const progress = item.portions > 0 ? Math.min(1, item.portionsDone / item.portions) : 0;

  // Optymistyczna liczba porcji: szybkie stuknięcia liczą od ostatnio żądanej wartości,
  // a nie od stanu bazy sprzed zapisu. Gdy baza ją potwierdzi, wracamy do danych z bazy.
  const [pending, setPending] = useState<number>();
  if (pending !== undefined && pending === item.portions) setPending(undefined);
  const portions = pending ?? item.portions;
  const changePortions = (next: number) => {
    setPending(next);
    void onPortions(next).then((saved) => {
      if (!saved) setPending(undefined);
    });
  };

  return (
    <li
      aria-label={name}
      className="flex flex-col gap-2 rounded-2xl bg-white px-4 py-3 shadow-sm dark:bg-neutral-900"
    >
      <div className="flex items-baseline justify-between gap-3">
        {recipe ? (
          <Link to={recipePath(recipe.id)} state={{ back }} className="font-medium">
            {name}
          </Link>
        ) : (
          <span className="font-medium text-amber-700 dark:text-amber-400">{name}</span>
        )}
        {kcal !== undefined && protein !== undefined && (
          <span className="shrink-0 text-xs text-neutral-500 tabular-nums">
            {kcal} kcal · {formatNumber(protein)} g B / porcja
          </span>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <div
          role="progressbar"
          aria-label={`Ugotowane porcje: ${name}`}
          aria-valuemin={0}
          aria-valuemax={item.portions}
          aria-valuenow={item.portionsDone}
          className="h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
        >
          <div
            className="h-full rounded-full bg-emerald-600"
            style={{ width: `${String(progress * 100)}%` }}
          />
        </div>
        <div className="flex min-h-11 items-center justify-between gap-2">
          <p className="text-xs text-neutral-500">
            {item.portionsDone} z {item.portions} ugotowanych
          </p>
          {item.portionsDone < item.portions ? (
            <button
              type="button"
              aria-label={`Ugotowałem: ${name}`}
              onClick={onCook}
              className="-mr-2 flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-emerald-700 active:bg-emerald-50 dark:text-emerald-400 dark:active:bg-emerald-950"
            >
              <ChefHat aria-hidden="true" className="size-5" />
              Ugotowałem
            </button>
          ) : (
            <span className="flex items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-400">
              <Check aria-hidden="true" className="size-4" />
              Ugotowane
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <Stepper
          value={portions}
          min={Math.max(1, item.portionsDone)}
          max={MAX_PLAN_PORTIONS}
          onChange={changePortions}
          label={`Porcje: ${name}`}
          decrementLabel={`Mniej porcji: ${name}`}
          incrementLabel={`Więcej porcji: ${name}`}
          format={portionsText}
        />
        <button
          type="button"
          aria-label={`Usuń z planu: ${name}`}
          disabled={item.portionsDone > 0}
          onClick={() => void onPortions(0)}
          className="flex size-11 items-center justify-center text-neutral-400 active:text-red-600 disabled:opacity-30"
        >
          <Trash2 aria-hidden="true" className="size-5" />
        </button>
      </div>
    </li>
  );
}
