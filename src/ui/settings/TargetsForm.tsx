import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, type Control } from 'react-hook-form';
import {
  previewCarbs,
  targetsFormSchema,
  type TargetsFormValues,
  type TargetsInput,
} from '../../application/settings/targets-form';
import { Field } from '../components/Field';

interface TargetsFormProps {
  readonly defaultValues: TargetsFormValues;
  readonly resetValues: TargetsFormValues;
  readonly onSubmit: (values: TargetsFormValues) => Promise<void>;
}

const INPUT =
  'min-h-11 w-full scroll-mt-24 rounded-xl border border-neutral-300 bg-white px-3 py-2 text-base tabular-nums aria-invalid:border-red-500 dark:border-neutral-700 dark:bg-neutral-900';

const FIELDS = [
  ['kcal', 'Kalorie (kcal)'],
  ['protein', 'Białko (g)'],
  ['fat', 'Tłuszcz (g)'],
] as const;

/** Cele dzienne: kcal, białko, tłuszcz i posiłki; węglowodany wyliczane na żywo (US-6.3). */
export function TargetsForm({ defaultValues, resetValues, onSubmit }: TargetsFormProps) {
  const {
    register,
    handleSubmit,
    getValues,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<TargetsFormValues, unknown, TargetsInput>({
    resolver: zodResolver(targetsFormSchema),
    defaultValues,
    mode: 'onTouched',
  });

  return (
    <form
      noValidate
      aria-label="Cele dzienne"
      // Use case parsuje surowe wartości ponownie — resolver służy tu do komunikatów przy polach.
      onSubmit={(e) => void handleSubmit(() => onSubmit(getValues()))(e)}
      className="flex flex-col gap-5"
    >
      <div className="grid grid-cols-2 gap-3">
        {FIELDS.map(([name, label]) => (
          <Field key={name} label={label} error={errors[name]?.message}>
            {(props) => (
              <input {...props} {...register(name)} className={INPUT} inputMode="numeric" />
            )}
          </Field>
        ))}
        <CarbsPreview control={control} />
      </div>

      <Field
        label="Posiłki dziennie"
        error={errors.mealsPerDay?.message}
        hint="Do podpowiedzi, ile porcji brakuje w planie tygodnia."
      >
        {(props) => (
          <input {...props} {...register('mealsPerDay')} className={INPUT} inputMode="numeric" />
        )}
      </Field>

      <div className="flex flex-col gap-3">
        <button
          type="submit"
          disabled={isSubmitting}
          className="min-h-12 rounded-xl bg-emerald-600 font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
        >
          Zapisz
        </button>
        <button
          type="button"
          onClick={() => {
            reset(resetValues);
          }}
          className="min-h-11 rounded-xl font-medium text-emerald-700 active:bg-neutral-100 dark:text-emerald-400 dark:active:bg-neutral-800"
        >
          Przywróć domyślne
        </button>
      </div>
    </form>
  );
}

/** Węglowodany dopełniają kalorie: (kcal − 4·B − 9·T) / 4. */
function CarbsPreview({
  control,
}: {
  readonly control: Control<TargetsFormValues, unknown, TargetsInput>;
}) {
  const [kcal, protein, fat] = useWatch({ control, name: ['kcal', 'protein', 'fat'] });
  const carbs = previewCarbs({ kcal, protein, fat });
  return (
    <div className="flex flex-col gap-1.5">
      <span id="carbs-label" className="text-sm font-medium">
        Węglowodany (g)
      </span>
      <output
        aria-labelledby="carbs-label"
        aria-describedby="carbs-hint"
        className="flex min-h-11 items-center rounded-xl bg-neutral-100 px-3 text-base font-semibold tabular-nums dark:bg-neutral-800"
      >
        {carbs ?? '—'}
      </output>
      <p id="carbs-hint" className="text-xs text-neutral-500">
        Wyliczone z reszty kalorii
      </p>
    </div>
  );
}
