import { describe, expect, it } from 'vitest';
import { anExercise, aWorkoutTemplate } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { applyPlanFile, PLAN_FORMAT, readPlanFile } from './plan-file';

const press = { name: 'Wyciskanie leżąc', muscle: 'chest', pattern: 'horizontal_push' };
const squat = { name: 'Przysiad', muscle: 'quads', pattern: 'squat' };
const file = (overrides: object = {}) => ({
  format: PLAN_FORMAT,
  version: 1,
  exercises: [
    {
      ...press,
      weightStepKg: 2.5,
      note: 'Łopatki ściągnięte',
      lastResult: [
        { kg: 72.5, reps: 8 },
        { kg: 72.5, reps: 6 },
      ],
    },
    { ...squat, weightStepKg: 5, holdWeight: true },
  ],
  workouts: [
    {
      name: 'A',
      exercises: [
        { name: 'Przysiad', sets: 3, repMin: 6, repMax: 8 },
        { name: 'Wyciskanie leżąc', sets: 2, repMin: 10, repMax: 10 },
      ],
    },
  ],
  ...overrides,
});

async function load(services: ReturnType<typeof createTestServices>, data: object = file()) {
  const result = await readPlanFile(services, JSON.stringify(data));
  if (!result.ok) throw new Error(result.error.message);
  await applyPlanFile(services, result.value.plan);
  return result.value;
}

describe('plan z pliku (US-10.11)', () => {
  it('dodaje ćwiczenia, ostatni wynik i treningi', async () => {
    const services = createTestServices();
    expect(await load(services)).toMatchObject({
      newExercises: 2,
      newWorkouts: ['A'],
      replacedWorkouts: [],
    });

    const lawka = await services.exercises.getBySlug('wyciskanie-lezac');
    expect(lawka).toMatchObject({ weightStep: 2500, note: 'Łopatki ściągnięte' });
    const sets = await services.workouts.listSetsByExercise(lawka?.id ?? '');
    expect(sets.map((s) => [s.weight, s.reps])).toEqual([
      [72_500, 8],
      [72_500, 6],
    ]);
    expect(await services.exercises.getBySlug('przysiad')).toMatchObject({ holdWeight: true });
    expect(lawka).not.toHaveProperty('holdWeight');
    const [template] = await services.workoutTemplates.list();
    expect(template?.exercises.map((e) => e.target)).toEqual([
      { sets: 3, repMin: 6, repMax: 8 },
      { sets: 2, repMin: 10, repMax: 10 },
    ]);
  });

  it('ponowne wczytanie podmienia trening i niczego nie dubluje', async () => {
    const services = createTestServices();
    await services.workoutTemplates.save(aWorkoutTemplate({ id: 'inny', name: 'Inny' }));
    await services.exercises.save(
      anExercise({
        id: 'moj',
        slug: 'przysiad',
        name: 'Przysiad',
        weightStep: 1000,
        archivedAt: 1,
      }),
    );
    await load(services);
    const [, before] = await services.workoutTemplates.list();
    const preview = await load(
      services,
      file({
        workouts: [{ name: 'A', exercises: [{ name: 'Przysiad', sets: 4, repMin: 5, repMax: 5 }] }],
      }),
    );

    expect(preview).toMatchObject({ newExercises: 0, newWorkouts: [], replacedWorkouts: ['A'] });
    const templates = await services.workoutTemplates.list();
    expect(templates.map((t) => t.name)).toEqual(['Inny', 'A']);
    expect(templates[1]).toMatchObject({ id: before?.id, exercises: [{ exerciseId: 'moj' }] });
    expect(await services.workouts.list()).toHaveLength(1);
    // Własne ustawienia ćwiczenia zostają; plan przywraca je z archiwum.
    const own = await services.exercises.getById('moj');
    expect(own?.weightStep).toBe(1000);
    expect(own).not.toHaveProperty('archivedAt');
  });

  it.each([
    ['tekst', 'To nie jest plik planu treningowego LockIn'],
    [JSON.stringify({ format: 'inny' }), 'To nie jest plik planu treningowego LockIn'],
    [
      JSON.stringify(file({ exercises: [{ ...press, muscle: 'noga', weightStepKg: 1 }] })),
      'Błąd w pliku planu (ćwiczenie 1, muscle)',
    ],
    [
      JSON.stringify(file({ exercises: [{ ...squat, weightStepKg: 5 }] })),
      'Błąd w pliku planu (trening 1, exercises.2.name)',
    ],
    [
      JSON.stringify(
        file({
          workouts: [
            { name: 'A', exercises: [{ name: 'Przysiad', sets: 3, repMin: 9, repMax: 8 }] },
          ],
        }),
      ),
      'Błąd w pliku planu (trening 1, exercises.1)',
    ],
  ])('odrzuca niepoprawny plik %#', async (text, message) => {
    const result = await readPlanFile(createTestServices(), text);
    expect(result).toMatchObject({ ok: false, error: { message } });
  });
});
