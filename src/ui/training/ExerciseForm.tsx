import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  exerciseFormSchema,
  type ExerciseFormOutput,
  type ExerciseFormValues,
} from '../../application/training/exercise-form';
import { Field } from '../components/Field';
import { INPUT } from '../components/input-class';
import { SelectField } from '../components/SelectField';
import { MUSCLE_LABELS, PATTERN_LABELS } from './labels';

interface ExerciseFormProps {
  readonly defaultValues: ExerciseFormValues;
  /** Pola wyniku startowego — tylko przy dodawaniu. */
  readonly withStartResult: boolean;
  readonly onSubmit: (values: ExerciseFormValues) => Promise<void>;
}

export function ExerciseForm({ defaultValues, withStartResult, onSubmit }: ExerciseFormProps) {
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ExerciseFormValues, unknown, ExerciseFormOutput>({
    resolver: zodResolver(exerciseFormSchema),
    defaultValues,
    mode: 'onTouched',
  });

  return (
    <form
      noValidate
      aria-label="Ćwiczenie"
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
      <SelectField
        label="Partia"
        placeholder="Wybierz partię"
        options={MUSCLE_LABELS}
        error={errors.muscle?.message}
        registration={register('muscle')}
      />
      <SelectField
        label="Ruch"
        placeholder="Wybierz ruch"
        hint="Ćwiczenia z tym samym ruchem będą swoimi zamiennikami, gdy maszyna jest zajęta"
        options={PATTERN_LABELS}
        error={errors.pattern?.message}
        registration={register('pattern')}
      />
      <Field
        label="Skok ciężaru (kg)"
        error={errors.weightStep?.message}
        hint="O ile najmniej możesz dołożyć"
      >
        {(props) => (
          <input {...props} {...register('weightStep')} className={INPUT} inputMode="decimal" />
        )}
      </Field>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          {...register('holdWeight')}
          className="size-5 shrink-0 accent-emerald-600"
        />
        <span>
          Nie proponuj większego ciężaru
          <span className="block text-sm text-neutral-500">Np. do czasu zgody fizjoterapeuty</span>
        </span>
      </label>
      <Field label="Notatka" error={errors.note?.message} hint="Widoczna podczas treningu">
        {(props) => <textarea {...props} {...register('note')} rows={2} className={INPUT} />}
      </Field>

      {withStartResult && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Ostatni wynik, jeśli pamiętasz</legend>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ciężar (kg)" error={errors.startWeight?.message}>
              {(props) => (
                <input
                  {...props}
                  {...register('startWeight')}
                  className={INPUT}
                  inputMode="decimal"
                />
              )}
            </Field>
            <Field label="Powtórzenia" error={errors.startReps?.message}>
              {(props) => (
                <input
                  {...props}
                  {...register('startReps')}
                  className={INPUT}
                  inputMode="numeric"
                />
              )}
            </Field>
          </div>
          <p className="mt-1.5 text-xs text-neutral-500">
            Hantle: ciężar jednego. Masa własnego ciała: 0.
          </p>
        </fieldset>
      )}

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
