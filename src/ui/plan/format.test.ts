import { describe, expect, it } from 'vitest';
import { formatWeekRange } from './format';

describe('formatWeekRange', () => {
  it('formatuje tydzień w jednym miesiącu, na przełomie miesięcy i lat', () => {
    expect(formatWeekRange('2026-12-21')).toBe('21–27 grudnia 2026');
    expect(formatWeekRange('2026-03-30')).toBe('30 marca – 5 kwietnia 2026');
    expect(formatWeekRange('2025-12-29')).toBe('29 grudnia 2025 – 4 stycznia 2026');
  });
});
