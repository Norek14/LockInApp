import { describe, expect, it } from 'vitest';
import { lastTopSet } from '../../domain/training';
import { anExercise, aWorkoutTemplate } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { archiveExercise, restoreExercise } from './archive-exercise';
import {
  EMPTY_EXERCISE_FORM,
  exerciseToFormValues,
  START_RESULT_INCOMPLETE,
  type ExerciseFormValues,
} from './exercise-form';
import { saveExercise } from './save-exercise';

const pulldown: ExerciseFormValues = {
  ...EMPTY_EXERCISE_FORM,
  name: 'Lat pulldown',
  muscle: 'back',
  pattern: 'vertical_pull',
  startWeight: '50',
  startReps: '10',
};

async function added(services = createTestServices(), values = pulldown) {
  const result = await saveExercise(services, { values });
  if (!result.ok) throw new Error(result.error.message);
  return { services, exercise: result.value };
}

describe('saveExercise (US-10.3)', () => {
  it('nowe ćwiczenie z wynikiem startowym: 50 kg × 10 jest ostatnim wynikiem', async () => {
    const { services, exercise } = await added();

    expect(exercise).toMatchObject({ slug: 'lat-pulldown', weightStep: 2500 });
    expect(exercise).not.toHaveProperty('note');
    const sets = await services.workouts.listSetsByExercise(exercise.id);
    expect(lastTopSet(sets)).toMatchObject({ weight: 50_000, reps: 10 });
    // Wynik startowy nie jest treningiem w toku.
    expect(await services.workouts.getActive()).toBeUndefined();
  });

  it('bez wyniku startowego nie tworzy treningu; ta sama nazwa dostaje wolny slug', async () => {
    const values = { ...pulldown, startWeight: '', startReps: '' };
    const { services } = await added(undefined, values);
    const { exercise } = await added(services, values);

    expect(exercise.slug).toBe('lat-pulldown-2');
    expect(await services.workouts.list()).toEqual([]);
  });

  it('edycja zachowuje id i slug, nie dopisuje wyniku, usuwa pustą notatkę', async () => {
    const { services, exercise } = await added(undefined, { ...pulldown, note: 'Bark: wolno' });
    expect(exercise.note).toBe('Bark: wolno');

    const result = await saveExercise(services, {
      id: exercise.id,
      values: { ...exerciseToFormValues(exercise), name: 'Ściąganie drążka', note: ' ' },
    });

    expect(result.ok && result.value).toEqual({
      id: exercise.id,
      slug: 'lat-pulldown',
      name: 'Ściąganie drążka',
      muscle: 'back',
      pattern: 'vertical_pull',
      weightStep: 2500,
    });
    expect(await services.workouts.list()).toHaveLength(1);
  });

  it.each([
    [{ name: ' ' }, 'Podaj nazwę'],
    [{ muscle: '' }, 'Wybierz partię'],
    [{ weightStep: '0' }, 'Musi być większe od 0'],
    [{ startWeight: 'dużo' }, 'Wpisz liczbę, np. 22,5'],
    [{ startWeight: '5000' }, 'Maks. 500 kg'],
    [{ startReps: '' }, START_RESULT_INCOMPLETE],
  ])('odrzuca %o', async (change, message) => {
    const services = createTestServices();
    const result = await saveExercise(services, { values: { ...pulldown, ...change } });
    expect(result.ok || result.error.message).toBe(message);
    expect(await services.exercises.list()).toEqual([]);
  });
});

describe('archiveExercise', () => {
  it('chowa i przywraca ćwiczenie, serie zostają', async () => {
    const { services, exercise } = await added();
    await archiveExercise(services, { exerciseId: exercise.id });
    expect(await services.exercises.list()).toEqual([]);
    expect(await services.workouts.listSetsByExercise(exercise.id)).toHaveLength(1);

    await restoreExercise(services, { exerciseId: exercise.id });
    expect(await services.exercises.list()).toEqual([exercise]);
  });

  it('ćwiczenie z aktywnego planu → błąd z nazwą treningu', async () => {
    const services = createTestServices();
    const exercise = anExercise();
    await services.exercises.save(exercise);
    await services.workoutTemplates.save(
      aWorkoutTemplate({
        name: 'Góra A',
        exercises: [
          { id: 'x', exerciseId: exercise.id, target: { sets: 3, repMin: 8, repMax: 12 } },
        ],
      }),
    );
    const result = await archiveExercise(services, { exerciseId: exercise.id });
    expect(result.ok || result.error.message).toBe('Ćwiczenie jest w planie: Góra A');
  });
});
