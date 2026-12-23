import { describe, expect, it } from 'vitest';
import type { Muscle, Workout, WorkoutSet, WorkoutTemplate } from './model';
import { exerciseRecords, filterExercises, lastTopSet, nextTemplate, suggestSet } from './training';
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

describe('exerciseRecords (US-10.8)', () => {
  const set = (weight: number, reps: number, createdAt: number) =>
    aSet({ workoutId: 'w', weight, reps, createdAt });

  it('największy ciężar i najlepsze powtórzenia przy każdym ciężarze', () => {
    const records = exerciseRecords([
      set(50_000, 10, 1),
      set(50_000, 12, 2),
      set(60_000, 5, 3),
      set(60_000, 6, 4),
      // Powtórzony rekord zachowuje pierwszą datę.
      set(50_000, 12, 5),
    ]);
    expect(records?.heaviest).toMatchObject({ weight: 60_000, reps: 6 });
    expect(records?.bestByWeight.map((s) => [s.weight, s.reps, s.createdAt])).toEqual([
      [60_000, 6, 4],
      [50_000, 12, 2],
    ]);
  });

  it('bez serii nie ma rekordów', () => {
    expect(exerciseRecords([])).toBeUndefined();
  });
});

describe('suggestSet (US-10.7)', () => {
  const target = { sets: 3, repMin: 8, repMax: 12 };
  const lastTime = (...rows: [kg: number, reps: number][]) =>
    rows.map(([kg, reps], i) =>
      aSet({ workoutId: 'w', weight: kg * 1000, reps, createdAt: i + 1 }),
    );
  const suggest = (rows: [number, number][], step = 2500) =>
    suggestSet(lastTime(...rows), target, { weightStep: step });

  it.each<[string, [number, number][], object]>([
    [
      '50 × 12, 12, 12 → 52,5 × 8',
      [
        [50, 12],
        [50, 12],
        [50, 12],
      ],
      { weight: 52_500, reps: 8, increase: true },
    ],
    [
      '50 × 12, 10, 9 → zostaje 50',
      [
        [50, 12],
        [50, 10],
        [50, 9],
      ],
      { weight: 50_000, reps: 12, increase: false },
    ],
    [
      'za mało serii (2 z 3) → zostaje',
      [
        [50, 12],
        [50, 12],
      ],
      { weight: 50_000, reps: 12, increase: false },
    ],
    [
      'rozgrzewka się nie liczy, powtórzenia ponad zakres tak',
      [
        [30, 12],
        [50, 14],
        [50, 12],
        [50, 12],
      ],
      { weight: 52_500, reps: 8, increase: true },
    ],
    ['poniżej zakresu → ten sam ciężar od dołu zakresu', [[50, 5]], { weight: 50_000, reps: 8 }],
    [
      'masa własnego ciała → bez dokładania',
      [
        [0, 12],
        [0, 12],
        [0, 12],
      ],
      { weight: 0, reps: 12, increase: false },
    ],
  ])('%s', (_, rows, expected) => {
    expect(suggest(rows)).toMatchObject(expected);
  });

  it('dokłada skok ciężaru ćwiczenia; bez historii nie ma podpowiedzi', () => {
    const full: [number, number][] = [
      [100, 12],
      [100, 12],
      [100, 12],
    ];
    expect(suggest(full, 5000)?.weight).toBe(105_000);
    expect(suggest([])).toBeUndefined();
  });

  it('US-10.12: blokada zatrzymuje ciężar mimo pełnego zakresu', () => {
    const full = lastTime([50, 12], [50, 12], [50, 12]);
    expect(suggestSet(full, target, { weightStep: 2500, holdWeight: true })).toEqual({
      weight: 50_000,
      reps: 12,
      increase: false,
    });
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
