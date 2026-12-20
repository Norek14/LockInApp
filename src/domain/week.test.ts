import { describe, expect, it } from 'vitest';
import { addWeeks, calendarDate, isIsoDate, mondayOf, weekEnd, weekStart } from './week';

const at = (iso: string) => Date.parse(iso);

describe('weekStart (Europe/Warsaw)', () => {
  it('zwraca poniedziałek dla każdego dnia tygodnia', () => {
    expect(weekStart(at('2026-12-21T10:00:00+01:00'))).toBe('2026-12-21'); // poniedziałek
    expect(weekStart(at('2026-12-24T18:00:00+01:00'))).toBe('2026-12-21'); // czwartek
    expect(weekStart(at('2026-12-27T23:59:59+01:00'))).toBe('2026-12-21'); // niedziela
  });

  it('granica tygodnia liczy się w czasie polskim, nie UTC', () => {
    // Poniedziałek 00:30 w Warszawie to jeszcze niedziela 23:30 UTC.
    expect(weekStart(at('2026-12-27T23:30:00Z'))).toBe('2026-12-28');
    // Niedziela 23:30 w Warszawie (22:30 UTC) należy jeszcze do poprzedniego tygodnia.
    expect(weekStart(at('2026-12-27T22:30:00Z'))).toBe('2026-12-21');
  });

  it('przechodzi przez przełom roku', () => {
    expect(weekStart(at('2027-01-01T12:00:00+01:00'))).toBe('2026-12-28');
    expect(weekEnd('2026-12-28')).toBe('2027-01-03');
  });

  it('zmiana czasu na letni (29.03.2026) nie przesuwa granic', () => {
    // Niedziela 29.03 — doba ma 23 h; poniedziałek 30.03 00:15 CEST = 29.03 22:15 UTC.
    expect(weekStart(at('2026-03-29T21:59:00Z'))).toBe('2026-03-23');
    expect(weekStart(at('2026-03-29T22:15:00Z'))).toBe('2026-03-30');
  });

  it('zmiana czasu na zimowy (25.10.2026) nie przesuwa granic', () => {
    // Niedziela 25.10 — doba ma 25 h; poniedziałek 26.10 00:15 CET = 25.10 23:15 UTC.
    expect(weekStart(at('2026-10-25T22:59:00Z'))).toBe('2026-10-19');
    expect(weekStart(at('2026-10-25T23:15:00Z'))).toBe('2026-10-26');
  });
});

describe('daty kalendarzowe', () => {
  it('calendarDate używa strefy', () => {
    expect(calendarDate(at('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
    expect(calendarDate(at('2026-12-31T23:30:00Z'), 'UTC')).toBe('2026-12-31');
  });

  it('addWeeks i mondayOf liczą na dniach, także przez zmianę czasu', () => {
    expect(addWeeks('2026-03-23', 1)).toBe('2026-03-30');
    expect(addWeeks('2026-10-26', -1)).toBe('2026-10-19');
    expect(addWeeks('2026-12-28', 1)).toBe('2027-01-04');
    expect(mondayOf('2026-03-29')).toBe('2026-03-23');
  });

  it('isIsoDate odrzuca niepoprawne daty', () => {
    expect(['2026-12-21', '2024-02-29'].every(isIsoDate)).toBe(true);
    expect(['2026-02-29', '2026-13-01', '21-12-2026', ''].some(isIsoDate)).toBe(false);
  });
});
