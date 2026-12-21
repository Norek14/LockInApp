import {
  BookOpen,
  ChevronDown,
  Clock,
  Search,
  Snowflake,
  TriangleAlert,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import {
  RECIPE_CATEGORIES,
  RECIPE_TASTES,
  type RecipeCategory,
  type RecipeTaste,
} from '../../domain/model';
import {
  filterRecipes,
  RECIPE_SORTS,
  roundMacros,
  type RecipeFilter,
  type RecipeSort,
  type RecipeSummary,
} from '../../domain/recipe-summary';
import { Chip, ChipBar } from '../components/Chip';
import {
  formatNumber,
  RECIPE_CATEGORY_LABELS,
  SORT_LABELS,
  TASTE_LABELS,
  TIME_LIMITS,
} from './labels';
import { EatSheet } from '../cooking/EatSheet';
import { backState, recipePath } from './paths';

const oneOf =
  <T extends string>(values: readonly T[]) =>
  (value: string | null): T | undefined =>
    values.find((v) => v === value);
const readCategory = oneOf<RecipeCategory>(RECIPE_CATEGORIES);
const readTaste = oneOf<RecipeTaste>(RECIPE_TASTES);
const readSort = oneOf<RecipeSort>(RECIPE_SORTS);
const readTime = (value: string | null) => TIME_LIMITS.find((t) => String(t) === value);

/** Parametry adresu: filtry przetrwają przejście do przepisu i powrót. */
type Param = 'q' | 'posilek' | 'smak' | 'mrozenie' | 'czas' | 'sort';
const FILTER_PARAMS: readonly Param[] = ['q', 'posilek', 'smak', 'mrozenie', 'czas'];

const CATEGORY_ORDER = Object.keys(RECIPE_CATEGORY_LABELS) as RecipeCategory[];

export function RecipeList({ summaries }: { readonly summaries: readonly RecipeSummary[] }) {
  const [params, setParams] = useSearchParams();
  const { search } = useLocation();
  const query = params.get('q') ?? '';
  const category = readCategory(params.get('posilek'));
  const taste = readTaste(params.get('smak'));
  const freezable = params.get('mrozenie') === '1';
  const maxMinutes = readTime(params.get('czas'));
  const sort = readSort(params.get('sort')) ?? 'name';
  const [eatingId, setEatingId] = useState<string>();
  const eating = summaries.find((s) => s.recipe.id === eatingId)?.recipe;

  const update = (changes: Partial<Record<Param, string | undefined>>) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  };
  const clearFilters = () => {
    update(Object.fromEntries(FILTER_PARAMS.map((p) => [p, undefined])));
  };

  const visible = useMemo(() => {
    const filter: RecipeFilter = {
      query,
      ...(category && { category }),
      ...(taste && { taste }),
      ...(freezable && { freezable }),
      ...(maxMinutes !== undefined && { maxMinutes }),
    };
    return filterRecipes(summaries, filter, sort);
  }, [summaries, query, category, taste, freezable, maxMinutes, sort]);

  if (summaries.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-center">
        <BookOpen aria-hidden="true" className="size-12 text-neutral-400" />
        <p className="font-semibold">Brak przepisów</p>
        <p className="max-w-xs text-sm text-neutral-600 dark:text-neutral-400">
          Zaimportuj przepisy z arkusza, żeby zacząć.
        </p>
        <Link
          to="/wiecej/import"
          className="flex min-h-11 items-center rounded-xl bg-emerald-600 px-5 font-semibold text-white active:bg-emerald-700"
        >
          Import z arkusza
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-neutral-400"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            update({ q: e.target.value });
          }}
          placeholder="Szukaj przepisu"
          aria-label="Szukaj przepisu"
          enterKeyHint="search"
          autoComplete="off"
          className="min-h-11 w-full rounded-xl border border-neutral-300 bg-white py-2 pr-11 pl-10 text-base [&::-webkit-search-cancel-button]:appearance-none dark:border-neutral-700 dark:bg-neutral-900"
        />
        {query !== '' && (
          <button
            type="button"
            aria-label="Wyczyść wyszukiwanie"
            onClick={() => {
              update({ q: undefined });
            }}
            className="absolute top-0 right-0 flex size-11 items-center justify-center text-neutral-500"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        )}
      </div>

      <ChipBar label="Posiłek">
        <Chip
          label="Wszystkie"
          active={category === undefined}
          onClick={() => {
            update({ posilek: undefined });
          }}
        />
        {CATEGORY_ORDER.map((c) => (
          <Chip
            key={c}
            label={RECIPE_CATEGORY_LABELS[c]}
            active={category === c}
            onClick={() => {
              update({ posilek: category === c ? undefined : c });
            }}
          />
        ))}
      </ChipBar>

      <ChipBar label="Filtry">
        <Chip
          label="Do mrożenia"
          active={freezable}
          onClick={() => {
            update({ mrozenie: freezable ? undefined : '1' });
          }}
        />
        {TIME_LIMITS.map((minutes) => (
          <Chip
            key={minutes}
            label={`Do ${String(minutes)} min`}
            active={maxMinutes === minutes}
            onClick={() => {
              update({ czas: maxMinutes === minutes ? undefined : String(minutes) });
            }}
          />
        ))}
        {RECIPE_TASTES.map((t) => (
          <Chip
            key={t}
            label={TASTE_LABELS[t]}
            active={taste === t}
            onClick={() => {
              update({ smak: taste === t ? undefined : t });
            }}
          />
        ))}
      </ChipBar>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-neutral-500" aria-live="polite">
          {visible.length} z {summaries.length}
        </p>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-neutral-500">Sortuj</span>
          <span className="relative">
            <select
              value={sort}
              onChange={(e) => {
                const next = readSort(e.target.value);
                update({ sort: next === 'name' ? undefined : next });
              }}
              className="min-h-11 appearance-none rounded-xl border border-neutral-300 bg-white pr-9 pl-3 text-base dark:border-neutral-700 dark:bg-neutral-900"
            >
              {RECIPE_SORTS.map((s) => (
                <option key={s} value={s}>
                  {SORT_LABELS[s]}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-neutral-500"
            />
          </span>
        </label>
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <p className="text-neutral-600 dark:text-neutral-400">
            Brak przepisów pasujących do filtrów.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="min-h-11 px-4 font-semibold text-emerald-700 dark:text-emerald-400"
          >
            Wyczyść filtry
          </button>
        </div>
      ) : (
        <ul aria-label="Przepisy" className="flex flex-col gap-2">
          {visible.map((summary) => (
            <RecipeCard
              key={summary.recipe.id}
              summary={summary}
              showDensity={sort === 'protein_density'}
              search={search}
              onEat={() => {
                setEatingId(summary.recipe.id);
              }}
            />
          ))}
        </ul>
      )}
      {eating && (
        <EatSheet
          key={eating.id}
          recipe={eating}
          onClose={() => {
            setEatingId(undefined);
          }}
        />
      )}
    </div>
  );
}

function RecipeCard({
  summary,
  showDensity,
  search,
  onEat,
}: {
  readonly summary: RecipeSummary;
  readonly showDensity: boolean;
  readonly search: string;
  readonly onEat: () => void;
}) {
  const { recipe, missingProducts } = summary;
  const macros = roundMacros(summary.macros);
  return (
    <li className="flex overflow-hidden rounded-2xl bg-white shadow-sm dark:bg-neutral-900">
      <Link
        to={recipePath(recipe.id)}
        state={backState(search)}
        className="flex min-w-0 flex-1 items-center gap-2 py-3 pl-4 active:bg-neutral-100 dark:active:bg-neutral-800"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-medium">{recipe.name}</span>
            <span className="flex shrink-0 items-center gap-1 text-sm text-neutral-500">
              <Clock aria-hidden="true" className="size-4 self-center" />
              {recipe.prepMinutes} min
            </span>
          </div>
          <p className="text-sm text-neutral-700 tabular-nums dark:text-neutral-300">
            <span className="font-semibold">{macros.kcal} kcal</span> ·{' '}
            {formatNumber(macros.protein)} g białka{' '}
            <span className="text-neutral-400">/ porcja</span>
            {showDensity && (
              <span className="text-emerald-700 dark:text-emerald-400">
                {' '}
                · {formatNumber(summary.proteinPer100Kcal)} g B / 100 kcal
              </span>
            )}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
            <span>{RECIPE_CATEGORY_LABELS[recipe.category]}</span>
            <span>{TASTE_LABELS[recipe.taste]}</span>
            {recipe.freezable && (
              <span className="flex items-center gap-1">
                <Snowflake aria-hidden="true" className="size-3.5" />
                Do mrożenia
              </span>
            )}
            {missingProducts > 0 && (
              <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <TriangleAlert aria-hidden="true" className="size-3.5" />
                Makro niepełne
              </span>
            )}
          </p>
        </div>
      </Link>
      <button
        type="button"
        aria-label={`Zjadłem: ${recipe.name}`}
        onClick={onEat}
        className="flex w-16 shrink-0 flex-col items-center justify-center gap-0.5 text-xs font-medium text-emerald-700 active:bg-emerald-50 dark:text-emerald-400 dark:active:bg-emerald-950"
      >
        <UtensilsCrossed aria-hidden="true" className="size-5" />
        Zjadłem
      </button>
    </li>
  );
}
