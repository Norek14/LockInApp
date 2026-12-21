import { describe, expect, it } from 'vitest';
import { plural, portionsAccusative, portionsText } from './plural';

describe('plural', () => {
  it('odmienia po polsku', () => {
    expect([0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 24, 25, 112, 122].map(portionsText)).toEqual([
      '0 porcji',
      '1 porcja',
      '2 porcje',
      '4 porcje',
      '5 porcji',
      '11 porcji',
      '12 porcji',
      '14 porcji',
      '21 porcji',
      '22 porcje',
      '24 porcje',
      '25 porcji',
      '112 porcji',
      '122 porcje',
    ]);
    expect(plural(3, 'przepis', 'przepisy', 'przepisów')).toBe('przepisy');
  });

  it('biernik: „zjadłem 1 porcję”', () => {
    expect([1, 2, 5, 21, 22].map(portionsAccusative)).toEqual([
      '1 porcję',
      '2 porcje',
      '5 porcji',
      '21 porcji',
      '22 porcje',
    ]);
  });
});
