import {
  Clock,
  Minus,
  Pencil,
  Plus,
  Refrigerator,
  Snowflake,
  Sun,
  TriangleAlert,
} from 'lucide-react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import { ZERO_MACROS, type Macros } from '../../domain/macros';
import type { Product } from '../../domain/model';
import { roundMacros, summarizeRecipes } from '../../domain/recipe-summary';
import {
  clampServings,
  MAX_SERVINGS,
  MIN_SERVINGS,
  scaleIngredients,
  scaleMacros,
  type ScaledIngredient,
} from '../../domain/recipe-scaling';
import { Screen } from '../components/Screen';
import { UNIT_LABELS } from '../products/labels';
import { formatNumber, RECIPE_CATEGORY_LABELS, servingsLabel, TASTE_LABELS } from './labels';
import { editRecipePath, readBack } from './paths';
import { useKeepScreenOn } from './useKeepScreenOn';
import { useRecipeDetails, type RecipeDetailsData } from './useRecipeDetails';

/** Szczegóły przepisu ze skalowaniem porcji (US-3.2). */
export function RecipeDetailsScreen() {
  const { id = '' } = useParams();
  const back = readBack(useLocation().state);
  const data = useRecipeDetails(id);

  if (data === undefined) {
    return (
      <Screen title="Przepis" backTo={back}>
        <p role="status" className="py-8 text-center text-neutral-500">
          Wczytuję przepis…
        </p>
      </Screen>
    );
  }
  if (data === null) {
    return (
      <Screen title="Przepis" backTo={back}>
        <p className="py-8 text-center">Nie znaleziono przepisu.</p>
        <Link to={back} className="block text-center font-semibold text-emerald-700">
          Wróć do listy
        </Link>
      </Screen>
    );
  }
  return (
    <Screen
      title={data.recipe.name}
      backTo={back}
      action={
        <Link
          to={editRecipePath(data.recipe.id)}
          // Formularz wraca do szczegółów, a te dalej do przefiltrowanej listy.
          state={{ back }}
          aria-label="Edytuj przepis"
          className="-mr-2 flex size-11 shrink-0 items-center justify-center text-emerald-700 dark:text-emerald-400"
        >
          <Pencil aria-hidden="true" className="size-6" />
        </Link>
      }
    >
      <RecipeDetails data={data} />
    </Screen>
  );
}

function RecipeDetails({ data }: { readonly data: RecipeDetailsData }) {
  const { recipe, ingredients, products } = data;
  const keepsScreenOn = useKeepScreenOn();
  // Liczba porcji w adresie: przetrwa przeładowanie i wygaszenie aplikacji w tle.
  const [params, setParams] = useSearchParams();
  const state: unknown = useLocation().state;
  const servings = clampServings(Number(params.get('porcje') ?? MIN_SERVINGS));
  const setServings = (next: number) => {
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        updated.set('porcje', String(clampServings(next)));
        return updated;
      },
      // Bez `state` zgubilibyśmy ścieżkę powrotu do przefiltrowanej listy.
      { replace: true, state },
    );
  };

  const lines = scaleIngredients(ingredients, products, servings);
  const [summary] = summarizeRecipes([recipe], ingredients, products);
  const perServing = summary?.macros ?? ZERO_MACROS;
  const missing = summary?.missingProducts ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-600 dark:text-neutral-400">
        <li>{RECIPE_CATEGORY_LABELS[recipe.category]}</li>
        <li>{TASTE_LABELS[recipe.taste]}</li>
        <li className="flex items-center gap-1">
          <Clock aria-hidden="true" className="size-4" />
          {recipe.prepMinutes} min
        </li>
        {recipe.fridgeDays !== undefined && (
          <li className="flex items-center gap-1">
            <Refrigerator aria-hidden="true" className="size-4" />
            {fridgeDaysLabel(recipe.fridgeDays)} w lodówce
          </li>
        )}
        {recipe.freezable && (
          <li className="flex items-center gap-1">
            <Snowflake aria-hidden="true" className="size-4" />
            Do mrożenia
          </li>
        )}
      </ul>

      {recipe.archivedAt !== undefined && (
        <p className="rounded-xl bg-neutral-200 p-3 text-sm dark:bg-neutral-800">
          Przepis jest zarchiwizowany — nie ma go na liście przepisów.
        </p>
      )}

      <MacroCard perServing={perServing} servings={servings} />

      {missing > 0 && (
        <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
          Brak produktu dla {missing} {missing === 1 ? 'składnika' : 'składników'} — makro jest
          niepełne.
        </p>
      )}

      <section aria-labelledby="ingredients-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="ingredients-heading" className="text-lg font-semibold">
            Składniki
          </h2>
          <ServingsStepper value={servings} onChange={setServings} />
        </div>
        {lines.length === 0 ? (
          <p className="text-neutral-600 dark:text-neutral-400">Przepis nie ma składników.</p>
        ) : (
          <ul
            aria-label="Składniki"
            className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
          >
            {lines.map((line) => (
              <IngredientRow key={line.id} line={line} />
            ))}
          </ul>
        )}
      </section>

      {recipe.equipment.length > 0 && (
        <section aria-labelledby="equipment-heading" className="flex flex-col gap-2">
          <h2 id="equipment-heading" className="text-lg font-semibold">
            Sprzęt
          </h2>
          <ul className="flex flex-wrap gap-2">
            {recipe.equipment.map((item) => (
              <li
                key={item}
                className="rounded-full border border-neutral-300 px-3 py-1 text-sm dark:border-neutral-700"
              >
                {item}
              </li>
            ))}
          </ul>
        </section>
      )}

      {recipe.instructions.trim() !== '' && (
        <section aria-labelledby="instructions-heading" className="flex flex-col gap-2">
          <h2 id="instructions-heading" className="text-lg font-semibold">
            Instrukcja
          </h2>
          <p className="text-base leading-relaxed whitespace-pre-line">{recipe.instructions}</p>
        </section>
      )}

      {keepsScreenOn && (
        <p className="flex items-center justify-center gap-1.5 text-xs text-neutral-500">
          <Sun aria-hidden="true" className="size-3.5" />
          Ekran nie wygaśnie, dopóki przepis jest otwarty
        </p>
      )}
    </div>
  );
}

function MacroCard({
  perServing,
  servings,
}: {
  readonly perServing: Macros;
  readonly servings: number;
}) {
  const portion = roundMacros(perServing);
  const total = roundMacros(scaleMacros(perServing, servings));
  const cells = [
    ['kcal', formatNumber(portion.kcal)],
    ['białko', `${formatNumber(portion.protein)} g`],
    ['węglowodany', `${formatNumber(portion.carbs)} g`],
    ['tłuszcz', `${formatNumber(portion.fat)} g`],
  ] as const;
  return (
    <section
      aria-label="Makro na porcję"
      className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-neutral-900"
    >
      <h2 className="text-sm font-medium text-neutral-500">Na porcję</h2>
      <dl className="grid grid-cols-4 gap-2 text-center">
        {cells.map(([label, value]) => (
          <div key={label} className="flex flex-col">
            <dt className="text-xs text-neutral-500">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {servings > 1 && (
        <p className="border-t border-neutral-100 pt-2 text-sm text-neutral-600 tabular-nums dark:border-neutral-800 dark:text-neutral-400">
          Razem ({servingsLabel(servings)}): {formatNumber(total.kcal)} kcal ·{' '}
          {formatNumber(total.protein)} g białka
        </p>
      )}
    </section>
  );
}

function ServingsStepper({
  value,
  onChange,
}: {
  readonly value: number;
  readonly onChange: (next: number) => void;
}) {
  const button =
    'flex size-11 items-center justify-center rounded-full border border-neutral-300 text-emerald-700 disabled:text-neutral-300 dark:border-neutral-700 dark:text-emerald-400';
  return (
    <div role="group" aria-label="Liczba porcji" className="flex items-center gap-2">
      <button
        type="button"
        aria-label="Mniej porcji"
        disabled={value <= MIN_SERVINGS}
        onClick={() => {
          onChange(value - 1);
        }}
        className={button}
      >
        <Minus aria-hidden="true" className="size-5" />
      </button>
      <output aria-live="polite" className="min-w-20 text-center font-semibold tabular-nums">
        {servingsLabel(value)}
      </output>
      <button
        type="button"
        aria-label="Więcej porcji"
        disabled={value >= MAX_SERVINGS}
        onClick={() => {
          onChange(value + 1);
        }}
        className={button}
      >
        <Plus aria-hidden="true" className="size-5" />
      </button>
    </div>
  );
}

function IngredientRow({ line }: { readonly line: ScaledIngredient }) {
  const { product } = line;
  return (
    <li className="flex min-h-12 items-baseline justify-between gap-3 px-4 py-2.5">
      <span className={product ? '' : 'text-amber-700 dark:text-amber-400'}>
        {product?.name ?? 'Nieznany produkt'}
      </span>
      <span className="shrink-0 text-right font-semibold tabular-nums">
        {formatQuantity(product, line.quantity)}
        {product?.baseUnit === 'szt' && line.grams !== undefined && line.grams > 0 && (
          <span className="block text-xs font-normal text-neutral-500">
            ok. {formatNumber(Math.round(line.grams))} g
          </span>
        )}
      </span>
    </li>
  );
}

function formatQuantity(product: Product | undefined, quantity: number): string {
  return `${formatNumber(quantity)} ${product ? UNIT_LABELS[product.baseUnit] : ''}`.trim();
}

function fridgeDaysLabel(days: number): string {
  return days === 1 ? '1 dzień' : `${String(days)} dni`;
}
