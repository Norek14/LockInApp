import { describe, expect, it } from 'vitest';
import { isValidSlug, slugify, uniqueSlug } from './slug';

describe('slugify', () => {
  it.each([
    ['Mleko 2%', 'mleko-2'],
    ['Jajka po turecku (çılbır)', 'jajka-po-turecku-cilbir'],
    ['Pierś z kurczaka', 'piers-z-kurczaka'],
    ['Żółć & Łosoś', 'zolc-and-losos'],
    ['  Oliwa / olej  ', 'oliwa-olej'],
    ['Sos zero kcal (np. KFD)', 'sos-zero-kcal-np-kfd'],
  ])('%s → %s', (name, slug) => {
    expect(slugify(name)).toBe(slug);
  });
});

describe('isValidSlug', () => {
  it.each(['mleko-2', 'a', 'skyr-naturalny-450'])('akceptuje %s', (slug) => {
    expect(isValidSlug(slug)).toBe(true);
  });

  it.each(['Mleko', 'mleko--2', '-mleko', 'mleko-', 'mleko_2', '', 'a'.repeat(81)])(
    'odrzuca %s',
    (slug) => {
      expect(isValidSlug(slug)).toBe(false);
    },
  );
});

describe('uniqueSlug', () => {
  it('zwraca bazę, gdy jest wolna', () => {
    expect(uniqueSlug('skyr', () => false)).toBe('skyr');
  });

  it('dopisuje kolejny wolny numer', () => {
    const taken = new Set(['skyr', 'skyr-2']);
    expect(uniqueSlug('skyr', (s) => taken.has(s))).toBe('skyr-3');
  });

  it('przycina długą bazę, żeby z sufiksem zmieścić się w limicie', () => {
    const base = `${'a'.repeat(78)}-b`;
    const result = uniqueSlug(base, (s) => s === base);
    expect(result).toBe(`${'a'.repeat(78)}-2`);
    expect(isValidSlug(result)).toBe(true);
  });
});
