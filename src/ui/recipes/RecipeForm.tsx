import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useFieldArray, useForm, useWatch, type Control } from 'react-hook-form';
import {
  readQuantity,
  recipeFormSchema,
  type RecipeFormOutput,
  type RecipeFormValues,
} from '../../application/recipes/recipe-form';
import { recipeMacros, type MacroIngredient } from '../../domain/macros';
import { RECIPE_TASTES, type Id, type Product } from '../../domain/model';
import { roundMacros } from '../../domain/recipe-summary';
import { Field } from '../components/Field';
import { UNIT_LABELS } from '../products/labels';
import { useToast } from '../toast/toast-context';
import { formatNumber, RECIPE_CATEGORY_LABELS, TASTE_LABELS } from './labels';
import { ProductPicker } from './ProductPicker';

interface RecipeFormProps {
  readonly defaultValues: RecipeFormValues;
  /** Aktywne produkty do wyboru w pickerze. */
  readonly catalog: readonly Product[];
  /** Wszystkie znane produkty (także zarchiwizowane ze składu) — nazwy, jednostki, makro. */
  readonly productById: ReadonlyMap<Id, Product>;
  readonly onSubmit: (values: RecipeFormValues) => Promise<void>;
}

type Form = Control<RecipeFormValues, unknown, RecipeFormOutput>;

/** Ścieżka pola ilości w tablicy składników (typ ścieżki react-hook-form). */
const quantityPath = (index: number) =>
  `ingredients.${String(index)}.quantity` as `ingredients.${number}.quantity`;

const INPUT =
  'min-h-11 w-full scroll-mt-24 rounded-xl border border-neutral-300 bg-white px-3 py-2 text-base aria-invalid:border-red-500 dark:border-neutral-700 dark:bg-neutral-900';

export function RecipeForm({ defaultValues, catalog, productById, onSubmit }: RecipeFormProps) {
  const {
    register,
    handleSubmit,
    getValues,
    setFocus,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RecipeFormValues, unknown, RecipeFormOutput>({
    resolver: zodResolver(recipeFormSchema),
    defaultValues,
    mode: 'onTouched',
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'ingredients' });
  const [picking, setPicking] = useState(false);
  // Produkt dodany w pickerze („Dodaj nowy produkt”) trafia do `productById` dopiero po
  // odświeżeniu zapytania — do tego czasu pamiętamy go tutaj.
  const [picked, setPicked] = useState<ReadonlyMap<Id, Product>>(new Map());
  const toast = useToast();
  const products = useMemo(() => new Map([...picked, ...productById]), [picked, productById]);

  const pick = (product: Product) => {
    setPicking(false);
    setPicked((current) => new Map(current).set(product.id, product));
    const index = getValues('ingredients').findIndex((row) => row.productId === product.id);
    if (index >= 0) {
      toast.show(`${product.name} jest już w przepisie — zmień ilość w jego wierszu`, 'info');
      setTimeout(() => {
        setFocus(quantityPath(index));
      });
      return;
    }
    append({ productId: product.id, quantity: '' }, { focusName: quantityPath(fields.length) });
  };

  const ingredientsError = errors.ingredients?.message ?? errors.ingredients?.root?.message;
  const selected = new Set(fields.map((field) => field.productId));

  return (
    <>
      <form
        noValidate
        aria-label="Przepis"
        onSubmit={(e) => void handleSubmit(() => onSubmit(getValues()))(e)}
        className="flex flex-col gap-5"
      >
        <Field label="Nazwa" error={errors.name?.message}>
          {(props) => (
            <input {...props} {...register('name')} className={INPUT} autoComplete="off" />
          )}
        </Field>

        <Field label="Posiłek" error={errors.category?.message}>
          {(props) => (
            <div className="relative">
              <select
                {...props}
                {...register('category')}
                className={`${INPUT} appearance-none pr-10`}
              >
                <option value="" disabled>
                  Wybierz posiłek
                </option>
                {Object.entries(RECIPE_CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-neutral-500"
              />
            </div>
          )}
        </Field>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Smak</legend>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-neutral-200 p-1 dark:bg-neutral-800">
            {RECIPE_TASTES.map((taste) => (
              <label
                key={taste}
                className="flex min-h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-medium has-checked:bg-white has-checked:shadow-sm dark:has-checked:bg-neutral-950"
              >
                <input type="radio" value={taste} {...register('taste')} className="sr-only" />
                {TASTE_LABELS[taste]}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Czas (min)" error={errors.prepMinutes?.message}>
            {(props) => (
              <input
                {...props}
                {...register('prepMinutes')}
                className={INPUT}
                inputMode="numeric"
              />
            )}
          </Field>
          <Field label="Dni w lodówce" error={errors.fridgeDays?.message}>
            {(props) => (
              <input
                {...props}
                {...register('fridgeDays')}
                className={INPUT}
                inputMode="numeric"
                placeholder="opcjonalnie"
              />
            )}
          </Field>
        </div>

        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" {...register('freezable')} className="size-5 accent-emerald-600" />
          Nadaje się do mrożenia
        </label>

        <section aria-labelledby="form-ingredients" className="flex flex-col gap-3">
          <h2 id="form-ingredients" className="text-lg font-semibold">
            Składniki <span className="text-sm font-normal text-neutral-500">na 1 porcję</span>
          </h2>
          <LiveMacros control={control} products={products} />

          {fields.length > 0 && (
            <ul
              aria-label="Składniki przepisu"
              className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
            >
              {fields.map((field, index) => {
                const product = products.get(field.productId);
                const name = product?.name ?? 'Nieznany produkt';
                const error = errors.ingredients?.[index]?.quantity?.message;
                const errorId = `${field.id}-error`;
                return (
                  <li key={field.id} className="flex flex-col gap-1 py-2 pr-1 pl-4">
                    <div className="flex items-center gap-2">
                      <label htmlFor={field.id} className="min-w-0 flex-1">
                        {name}
                      </label>
                      <div className="relative w-28 shrink-0">
                        <input
                          id={field.id}
                          {...register(quantityPath(index))}
                          inputMode="numeric"
                          aria-invalid={error !== undefined}
                          {...(error !== undefined && { 'aria-describedby': errorId })}
                          className={`${INPUT} pr-10 text-right tabular-nums`}
                        />
                        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-neutral-500">
                          {product ? UNIT_LABELS[product.baseUnit] : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`Usuń ${name}`}
                        onClick={() => {
                          remove(index);
                        }}
                        className="flex size-11 shrink-0 items-center justify-center text-neutral-400 active:text-red-600"
                      >
                        <Trash2 aria-hidden="true" className="size-5" />
                      </button>
                    </div>
                    {error !== undefined && (
                      <p
                        id={errorId}
                        className="pr-3 text-right text-sm text-red-600 dark:text-red-400"
                      >
                        {error}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {ingredientsError !== undefined && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {ingredientsError}
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              setPicking(true);
            }}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-600 font-semibold text-emerald-700 dark:text-emerald-400"
          >
            <Plus aria-hidden="true" className="size-5" />
            Dodaj składnik
          </button>
        </section>

        <Field
          label="Sprzęt"
          error={errors.equipment?.message}
          hint="Oddziel przecinkami, np. patelnia, blender"
        >
          {(props) => (
            <input {...props} {...register('equipment')} className={INPUT} autoComplete="off" />
          )}
        </Field>

        <Field label="Instrukcja" error={errors.instructions?.message}>
          {(props) => (
            <textarea {...props} {...register('instructions')} rows={6} className={INPUT} />
          )}
        </Field>

        <button
          type="submit"
          disabled={isSubmitting}
          className="min-h-12 rounded-xl bg-emerald-600 font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
        >
          Zapisz
        </button>
      </form>

      {/* Poza <form>: picker ma własny formularz nowego produktu. */}
      {picking && (
        <ProductPicker
          products={catalog}
          selected={selected}
          onPick={pick}
          onClose={() => {
            setPicking(false);
          }}
        />
      )}
    </>
  );
}

/** Makro porcji liczone na żywo z wpisanych ilości (niepoprawne ilości pomijamy). */
function LiveMacros({
  control,
  products,
}: {
  readonly control: Form;
  readonly products: ReadonlyMap<Id, Product>;
}) {
  const rows = useWatch({ control, name: 'ingredients' });
  const resolved: MacroIngredient[] = [];
  for (const row of rows) {
    const product = products.get(row.productId);
    const quantity = readQuantity(row.quantity);
    if (product && quantity !== undefined) resolved.push({ product, quantity });
  }
  const macros = roundMacros(recipeMacros(resolved));
  return (
    <p
      aria-label="Makro na porcję"
      aria-live="polite"
      className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 tabular-nums dark:bg-emerald-950 dark:text-emerald-100"
    >
      <span className="font-semibold">{formatNumber(macros.kcal)} kcal</span> · B{' '}
      {formatNumber(macros.protein)} g · W {formatNumber(macros.carbs)} g · T{' '}
      {formatNumber(macros.fat)} g <span className="opacity-70">/ porcja</span>
    </p>
  );
}
