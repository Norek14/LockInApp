import { zodResolver } from '@hookform/resolvers/zod';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router';
import {
  activityFormSchema,
  activityToFormValues,
  deleteActivity,
  saveActivity,
  type ActivityFormOutput,
  type ActivityFormValues,
} from '../../application/training/activity';
import { calendarDate } from '../../domain/week';
import { Field } from '../components/Field';
import { INPUT } from '../components/input-class';
import { Screen } from '../components/Screen';
import { SelectField } from '../components/SelectField';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { ConfirmSheet } from './ConfirmSheet';
import { ACTIVITY_LABELS } from './labels';
import { WORKOUT_HISTORY_PATH, WORKOUT_PATH } from './paths';

/** Koszykówka i tlen: dodawanie i edycja (`/silownia/trening/aktywnosc/…`) — US-10.13. */
export function ActivityFormScreen() {
  const { id } = useParams();
  const services = useServices();
  const toast = useToast();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  // `null` = brak aktywności; `undefined` = jeszcze wczytuję.
  const existing = useLiveQuery(
    async () => (id === undefined ? null : ((await services.activities.getById(id)) ?? null)),
    [services.activities, id],
  );
  const back = id === undefined ? WORKOUT_PATH : WORKOUT_HISTORY_PATH;
  const title = id === undefined ? 'Nowa aktywność' : 'Edycja aktywności';

  if (id !== undefined && !existing) {
    return (
      <Screen title={title} backTo={back}>
        {existing === undefined ? (
          <p role="status" className="py-8 text-center text-neutral-500">
            Wczytuję aktywność…
          </p>
        ) : (
          <p className="py-8 text-center">Nie znaleziono aktywności.</p>
        )}
      </Screen>
    );
  }

  const submit = async (values: ActivityFormValues) => {
    const result = await saveActivity(services, { ...(id !== undefined && { id }), values });
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    toast.show(id === undefined ? 'Dodano aktywność' : 'Zapisano zmiany', 'success');
    void navigate(back);
  };

  const remove = async () => {
    if (id === undefined) return;
    const result = await deleteActivity(services, { activityId: id });
    if (!result.ok) {
      setConfirming(false);
      toast.showError(result.error);
      return;
    }
    toast.show('Usunięto aktywność', 'success');
    void navigate(back, { replace: true });
  };

  const today = calendarDate(services.clock.now());
  return (
    <Screen title={title} backTo={back}>
      <div className="flex flex-col gap-4 pb-24">
        <ActivityForm
          key={id ?? 'new'}
          today={today}
          defaultValues={
            existing
              ? activityToFormValues(existing)
              : { kind: '', date: today, minutes: '', note: '' }
          }
          onSubmit={submit}
        />
        {existing && (
          <button
            type="button"
            onClick={() => {
              setConfirming(true);
            }}
            className="min-h-12 font-semibold text-red-600 dark:text-red-400"
          >
            Usuń aktywność
          </button>
        )}
      </div>
      {confirming && (
        <ConfirmSheet
          title="Usunąć aktywność?"
          description="Zniknie z historii i z bilansu tygodnia. Tego nie da się cofnąć."
          confirmLabel="Usuń"
          cancelLabel="Zostaw"
          onConfirm={remove}
          onClose={() => {
            setConfirming(false);
          }}
        />
      )}
    </Screen>
  );
}

function ActivityForm({
  defaultValues,
  today,
  onSubmit,
}: {
  readonly defaultValues: ActivityFormValues;
  readonly today: string;
  readonly onSubmit: (values: ActivityFormValues) => Promise<void>;
}) {
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ActivityFormValues, unknown, ActivityFormOutput>({
    resolver: zodResolver(activityFormSchema),
    defaultValues,
    mode: 'onTouched',
  });
  return (
    <form
      noValidate
      aria-label="Aktywność"
      onSubmit={(e) => void handleSubmit(() => onSubmit(getValues()))(e)}
      className="flex flex-col gap-5"
    >
      <SelectField
        label="Rodzaj"
        placeholder="Wybierz aktywność"
        options={ACTIVITY_LABELS}
        error={errors.kind?.message}
        registration={register('kind')}
      />
      <Field label="Data" error={errors.date?.message}>
        {(props) => (
          // Bez `appearance-none` Safari na iOS wypycha pole poza ekran.
          <input
            {...props}
            {...register('date')}
            type="date"
            max={today}
            className={`${INPUT} min-w-0 appearance-none`}
          />
        )}
      </Field>
      <Field label="Czas (min)" error={errors.minutes?.message}>
        {(props) => (
          <input
            {...props}
            {...register('minutes')}
            className={INPUT}
            inputMode="numeric"
            autoComplete="off"
          />
        )}
      </Field>
      <Field label="Notatka" error={errors.note?.message} hint="Np. mecz albo spokojne tempo">
        {(props) => <textarea {...props} {...register('note')} rows={2} className={INPUT} />}
      </Field>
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
