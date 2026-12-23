import { z } from 'zod';
import { ACTIVITY_KINDS, type Activity, type ActivityKind, type Id } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import { calendarDate, isIsoDate } from '../../domain/week';
import type { AppServices } from '../services';

/** Koszykówka i tlen (US-10.13); ten sam schemat waliduje formularz i use case. */

export const ACTIVITY_NOTE_MAX_LENGTH = 200;
/** 10 godzin — powyżej to na pewno literówka. */
const MAX_MINUTES = 600;

export const activityFormSchema = z.object({
  kind: z
    .string()
    .refine((value) => (ACTIVITY_KINDS as readonly string[]).includes(value), 'Wybierz aktywność')
    .transform((value) => value as ActivityKind),
  date: z.string().refine(isIsoDate, 'Podaj datę'),
  minutes: z
    .string()
    .trim()
    .min(1, 'Podaj czas')
    .regex(/^\d+$/, 'Wpisz liczbę całkowitą')
    .transform(Number)
    .pipe(
      z
        .number()
        .min(1, 'Min. 1')
        .max(MAX_MINUTES, `Maks. ${String(MAX_MINUTES)}`),
    ),
  note: z
    .string()
    .trim()
    .max(ACTIVITY_NOTE_MAX_LENGTH, `Maks. ${String(ACTIVITY_NOTE_MAX_LENGTH)} znaków`),
});

export type ActivityFormValues = z.input<typeof activityFormSchema>;
export type ActivityFormOutput = z.output<typeof activityFormSchema>;

export const activityToFormValues = (activity: Activity): ActivityFormValues => ({
  kind: activity.kind,
  date: activity.date,
  minutes: String(activity.minutes),
  note: activity.note ?? '',
});

const NOT_FOUND: DomainError = {
  code: 'ACTIVITY_NOT_FOUND',
  message: 'Nie znaleziono aktywności',
};
const invalid = (message: string) => err({ code: 'ACTIVITY_INVALID', message });

export async function saveActivity(
  {
    activities,
    unitOfWork,
    ids,
    clock,
  }: Pick<AppServices, 'activities' | 'unitOfWork' | 'ids' | 'clock'>,
  {
    id,
    values,
  }: {
    /** Brak = nowa aktywność. */
    readonly id?: Id;
    readonly values: ActivityFormValues;
  },
): Promise<Result<Activity, DomainError>> {
  const parsed = activityFormSchema.safeParse(values);
  if (!parsed.success) {
    return invalid(parsed.error.issues[0]?.message ?? 'Niepoprawna aktywność');
  }
  const { note, ...fields } = parsed.data;
  if (fields.date > calendarDate(clock.now())) return invalid('Data nie może być z przyszłości');
  return unitOfWork.run(async () => {
    if (id !== undefined && !(await activities.getById(id))) return err(NOT_FOUND);
    const activity: Activity = { id: id ?? ids.next(), ...fields, ...(note !== '' && { note }) };
    await activities.save(activity);
    return ok(activity);
  });
}

export async function deleteActivity(
  { activities, unitOfWork }: Pick<AppServices, 'activities' | 'unitOfWork'>,
  { activityId }: { readonly activityId: Id },
): Promise<Result<void, DomainError>> {
  return unitOfWork.run(async () => {
    if (!(await activities.getById(activityId))) return err(NOT_FOUND);
    await activities.delete(activityId);
    return ok(undefined);
  });
}
