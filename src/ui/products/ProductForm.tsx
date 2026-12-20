import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown, TriangleAlert } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useForm, useWatch, type Control } from 'react-hook-form';
import {
  productFormSchema,
  readDecimal,
  type ProductFormValues,
  type ProductInput,
} from '../../application/products/product-form';
import { kcalDeviation } from '../../domain/macros';
import { BASE_UNITS } from '../../domain/model';
import { CATEGORY_LABELS, UNIT_LABELS } from './labels';

/** Próg miękkiego ostrzeżenia: kcal z etykiety vs 4·B + 4·W + 9·T. */
export const KCAL_WARNING_THRESHOLD = 0.15;

interface ProductFormProps {
  readonly defaultValues: ProductFormValues;
  readonly onSubmit: (values: ProductFormValues) => Promise<void>;
}

const INPUT =
  'min-h-11 w-full scroll-mt-24 rounded-xl border border-neutral-300 bg-white px-3 py-2 text-base aria-invalid:border-red-500 dark:border-neutral-700 dark:bg-neutral-900';

export function ProductForm({ defaultValues, onSubmit }: ProductFormProps) {
  const {
    register,
    handleSubmit,
    getValues,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues, unknown, ProductInput>({
    resolver: zodResolver(productFormSchema),
    defaultValues,
    mode: 'onTouched',
  });
  const baseUnit = useWatch({ control, name: 'baseUnit' });
  const per = baseUnit === 'ml' ? 'ml' : 'g';
  const unit = BASE_UNITS.find((u) => u === baseUnit) ?? 'g';

  return (
    <form
      noValidate
      aria-label="Produkt"
      // Use case parsuje surowe wartości ponownie — resolver służy tu do komunikatów przy polach.
      onSubmit={(e) => void handleSubmit(() => onSubmit(getValues()))(e)}
      className="flex flex-col gap-5"
    >
      <Field label="Nazwa" error={errors.name?.message}>
        {(props) => (
          <input
            {...props}
            {...register('name')}
            className={INPUT}
            autoComplete="off"
            enterKeyHint="next"
          />
        )}
      </Field>

      <Field label="Dział" error={errors.category?.message}>
        {(props) => (
          <div className="relative">
            <select
              {...props}
              {...register('category')}
              className={`${INPUT} appearance-none pr-10`}
            >
              <option value="" disabled>
                Wybierz dział
              </option>
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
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
        <legend className="mb-1.5 text-sm font-medium">Jednostka</legend>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-neutral-200 p-1 dark:bg-neutral-800">
          {BASE_UNITS.map((unit) => (
            <label
              key={unit}
              className="flex min-h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-medium has-checked:bg-white has-checked:shadow-sm dark:has-checked:bg-neutral-950"
            >
              <input type="radio" value={unit} {...register('baseUnit')} className="sr-only" />
              {UNIT_LABELS[unit]}
            </label>
          ))}
        </div>
      </fieldset>

      {baseUnit === 'szt' && (
        <Field label="Waga 1 szt. (g)" error={errors.gramsPerPiece?.message}>
          {(props) => (
            <input
              {...props}
              {...register('gramsPerPiece')}
              className={INPUT}
              inputMode="decimal"
            />
          )}
        </Field>
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1.5 text-sm font-medium">Wartości odżywcze na 100 {per}</legend>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ['kcal', 'Kalorie (kcal)'],
              ['protein', 'Białko (g)'],
              ['carbs', 'Węglowodany (g)'],
              ['fat', 'Tłuszcz (g)'],
            ] as const
          ).map(([name, label]) => (
            <Field key={name} label={label} error={errors[name]?.message}>
              {(props) => (
                <input {...props} {...register(name)} className={INPUT} inputMode="decimal" />
              )}
            </Field>
          ))}
        </div>
        <KcalWarning control={control} />
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <Field label={`Opakowanie (${UNIT_LABELS[unit]})`} error={errors.packageSize?.message}>
          {(props) => (
            <input {...props} {...register('packageSize')} className={INPUT} inputMode="numeric" />
          )}
        </Field>
        <Field label="Opis opakowania" error={errors.packageLabel?.message}>
          {(props) => (
            <input
              {...props}
              {...register('packageLabel')}
              className={INPUT}
              placeholder="np. kubek 450 g"
              autoComplete="off"
            />
          )}
        </Field>
      </div>

      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" {...register('isStaple')} className="size-5 accent-emerald-600" />
        <span>
          Zawsze w domu
          <span className="block text-sm text-neutral-500">
            Bez liczenia ilości, tylko flaga „kończy się”
          </span>
        </span>
      </label>

      <button
        type="submit"
        disabled={isSubmitting}
        className="min-h-12 rounded-xl bg-emerald-600 font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
      >
        Zapisz
      </button>
    </form>
  );
}

interface FieldControlProps {
  readonly id: string;
  readonly 'aria-invalid': boolean;
  readonly 'aria-describedby'?: string;
}

function Field({
  label,
  error,
  children,
}: {
  readonly label: string;
  readonly error: string | undefined;
  readonly children: (props: FieldControlProps) => ReactNode;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error !== undefined,
        ...(error !== undefined && { 'aria-describedby': errorId }),
      })}
      {error !== undefined && (
        <p id={errorId} className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

/** Miękkie ostrzeżenie (nie blokuje zapisu): etykieta często zaokrągla albo ma literówkę. */
function KcalWarning({
  control,
}: {
  readonly control: Control<ProductFormValues, unknown, ProductInput>;
}) {
  const [kcal, protein, carbs, fat] = useWatch({
    control,
    name: ['kcal', 'protein', 'carbs', 'fat'],
  }).map(readDecimal);
  if (kcal === undefined || protein === undefined || carbs === undefined || fat === undefined) {
    return null;
  }
  const macros = { kcal, protein, carbs, fat };
  if (kcalDeviation(macros) <= KCAL_WARNING_THRESHOLD) return null;

  const computed = Math.round(4 * protein + 4 * carbs + 9 * fat);
  return (
    <p
      role="status"
      className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200"
    >
      <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
      <span>
        Kalorie nie zgadzają się z makro: z 4·B + 4·W + 9·T wychodzi ~{computed} kcal. Sprawdź
        etykietę — zapis jest możliwy.
      </span>
    </p>
  );
}
