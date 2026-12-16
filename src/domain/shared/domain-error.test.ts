import { describe, expect, it } from 'vitest';
import { isDomainError } from './domain-error';

describe('isDomainError', () => {
  it('rozpoznaje obiekt z code i message', () => {
    expect(isDomainError({ code: 'X', message: 'y' })).toBe(true);
  });

  it.each([null, undefined, 'tekst', new Error('e'), { code: 1, message: 'y' }])(
    'odrzuca %s',
    (value) => {
      expect(isDomainError(value)).toBe(false);
    },
  );
});
