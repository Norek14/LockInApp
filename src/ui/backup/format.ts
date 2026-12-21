import type { Timestamp } from '../../domain/model';
import { PLAN_TIME_ZONE } from '../../domain/week';

const dateTime = new Intl.DateTimeFormat('pl-PL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: PLAN_TIME_ZONE,
});

const shortDate = new Intl.DateTimeFormat('pl-PL', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: PLAN_TIME_ZONE,
});

/** „21 grudnia 2026 o 14:05” (zależnie od ICU: „21 grudnia 2026 14:05”). */
export const formatBackupDateTime = (instant: Timestamp) => dateTime.format(instant);

/** „21.12.2026”. */
export const formatBackupDate = (instant: Timestamp) => shortDate.format(instant);
