import { describe, expect, it } from 'vitest';
import { daysSince, needsBackupReminder, snoozedUntil } from './backup-reminder';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 21, 12);

describe('needsBackupReminder', () => {
  it('kopia starsza niż 7 dni → przypomnienie; 7 dni lub mniej → nie', () => {
    expect(needsBackupReminder({ now: NOW, lastBackupAt: NOW - 7 * DAY - 1, hasData: true })).toBe(
      true,
    );
    expect(needsBackupReminder({ now: NOW, lastBackupAt: NOW - 7 * DAY, hasData: true })).toBe(
      false,
    );
    expect(needsBackupReminder({ now: NOW, lastBackupAt: NOW - DAY, hasData: true })).toBe(false);
  });

  it('nigdy nie zrobiona kopia → przypomnienie, ale nie przy pustej bazie', () => {
    expect(needsBackupReminder({ now: NOW, hasData: true })).toBe(true);
    expect(needsBackupReminder({ now: NOW, hasData: false })).toBe(false);
  });

  it('odłożenie na 3 dni ukrywa baner do upływu terminu', () => {
    const until = snoozedUntil(NOW);
    expect(until).toBe(NOW + 3 * DAY);
    expect(needsBackupReminder({ now: NOW + 2 * DAY, snoozedUntil: until, hasData: true })).toBe(
      false,
    );
    expect(needsBackupReminder({ now: until, snoozedUntil: until, hasData: true })).toBe(true);
  });

  it('daysSince liczy pełne dni', () => {
    expect(daysSince(NOW, NOW - 12 * DAY - 5)).toBe(12);
    expect(daysSince(NOW, NOW + 5)).toBe(0);
  });
});
