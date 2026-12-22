import { describe, expect, it } from 'vitest';
import type { Muscle, Workout, WorkoutSet, WorkoutTemplate } from './model';
import { filterExercises, lastTopSet, nextTemplate } from './training';
import { formatWeight, kilogramsText, parseKilograms } from './weight';

const anExercise = (name: string, muscle: Muscle) => ({ name, muscle });
const aSet = (fields: Pick<WorkoutSet, 'workoutId' | 'weight' | 'reps' | 'createdAt'>) => ({
  id: `s${String(fields.createdAt)}`,
  entryId: 'entry',
  exerciseId: 'exercise',
  ...fields,
});

describe('ciężar w gramach', () => {
  it.each([
    ['22,5', 22_500],
    ['1.25', 1250],
    [' 80 ', 80_000],
    ['0', 0],
    // 1,1 * 1000 daje w zmiennym przecinku 1100,0000000000002.
    ['1,1', 1100],
  ])('parseKilograms(%s) → %i g', (text, grams) => {
    expect(parseKilograms(text)).toBe(grams);
  });

  it.each(['', '-5', 'abc', '1,234', '5 kg'])('odrzuca „%s”', (text) => {
    expect(parseKilograms(text)).toBeUndefined();
  });

  it('formatuje z przecinkiem i bez zbędnych zer', () => {
    expect(formatWeight(22_500)).toBe('22,5 kg');
    expect(formatWeight(80_000)).toBe('80 kg');
    expect(kilogramsText(1250)).toBe('1,25');
  });
});

describe('filterExercises', () => {
  it('szuka bez polskich znaków i filtruje partię', () => {
    const press = anExercise('Wyciskanie żołnierskie', 'shoulders');
    const bench = anExercise('Wyciskanie leżąc', 'chest');
    expect(filterExercises([press, bench], { query: 'zolnierskie' })).toEqual([press]);
    expect(filterExercises([press, bench], { query: 'wyciskanie', muscle: 'chest' })).toEqual([
      bench,
    ]);
    expect(filterExercises([press, bench], {})).toHaveLength(2);
  });
});

describe('lastTopSet', () => {
  it('bierze najcięższą serię ostatniego treningu, nie rekord z przeszłości', () => {
    const record = aSet({ workoutId: 'w1', weight: 100_000, reps: 5, createdAt: 1 });
    const warmUp = aSet({ workoutId: 'w2', weight: 40_000, reps: 12, createdAt: 2 });
    const best = aSet({ workoutId: 'w2', weight: 80_000, reps: 8, createdAt: 3 });
    const tired = aSet({ workoutId: 'w2', weight: 80_000, reps: 6, createdAt: 4 });
    expect(lastTopSet([record, warmUp, best, tired])).toEqual(best);
    expect(lastTopSet([])).toBeUndefined();
  });
});

describe('nextTemplate', () => {
  const template = (id: string, position: number): WorkoutTemplate => ({
    id,
    name: id,
    position,
    exercises: [],
  });
  const done = (templateId?: string): Workout => ({
    id: `w-${templateId ?? 'free'}`,
    name: 'x',
    startedAt: 1,
    finishedAt: 2,
    entries: [],
    ...(templateId !== undefined && { templateId }),
  });
  const plan = [template('a', 0), template('b', 1)];

  it('po ostatnim z planu wraca do pierwszego; pomija treningi bez planu i usunięte z planu', () => {
    expect(nextTemplate(plan, [])?.id).toBe('a');
    expect(nextTemplate(plan, [done(), done('stary'), done('a')])?.id).toBe('b');
    expect(nextTemplate(plan, [done('b'), done('a')])?.id).toBe('a');
    expect(nextTemplate([], [done('a')])).toBeUndefined();
  });
});
