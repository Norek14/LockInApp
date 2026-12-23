import { describe, expect, it } from 'vitest';
import type { DomainError } from '../../domain/shared/domain-error';
import type { Result } from '../../domain/shared/result';
import { anExercise } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import {
  addSet,
  addWorkoutExercise,
  deleteFinishedWorkout,
  deleteSet,
  discardWorkout,
  finishWorkout,
  removeWorkoutExercise,
  startWorkout,
  updateSet,
} from './workout';
import { saveTemplate } from './workout-template';

function value<T>(result: Result<T, DomainError>): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}
const code = (result: Result<unknown, DomainError>) => (result.ok ? 'ok' : result.error.code);

const target = { sets: 3, repMin: 6, repMax: 10 };

async function setup() {
  let now = 1000;
  const services = createTestServices({ clock: { now: () => ++now } });
  for (const id of ['przysiad', 'uginanie', 'lydki']) {
    await services.exercises.save(anExercise({ id }));
  }
  const template = value(
    await saveTemplate(services, {
      name: 'Dół A',
      exercises: [
        { exerciseId: 'przysiad', target },
        { exerciseId: 'uginanie', target },
      ],
    }),
  );
  const workout = value(await startWorkout(services, { templateId: template.id }));
  const entryId = workout.entries[0]?.id ?? '';
  return { services, template, workout, workoutId: workout.id, entryId };
}

describe('zapis treningu (US-10.5)', () => {
  it('start z planu kopiuje ćwiczenia; późniejsza zmiana planu nie rusza treningu', async () => {
    const { services, template, workout } = await setup();
    expect(workout).toMatchObject({
      templateId: template.id,
      name: 'Dół A',
      entries: [
        { exerciseId: 'przysiad', target },
        { exerciseId: 'uginanie', target },
      ],
    });

    await saveTemplate(services, {
      id: template.id,
      name: 'Dół B',
      exercises: [{ exerciseId: 'lydki', target }],
    });
    expect(await services.workouts.getActive()).toEqual(workout);
  });

  it('drugi trening naraz jest zablokowany', async () => {
    const { services } = await setup();
    expect(code(await startWorkout(services, {}))).toBe('WORKOUT_ACTIVE');
  });

  it('serie: zapis, poprawka i usunięcie', async () => {
    const { services, workoutId, entryId } = await setup();
    const first = value(await addSet(services, { workoutId, entryId, weight: 80_000, reps: 8 }));
    const second = value(await addSet(services, { workoutId, entryId, weight: 80_000, reps: 7 }));
    expect(first).toMatchObject({ exerciseId: 'przysiad', weight: 80_000, reps: 8 });

    await updateSet(services, { workoutId, setId: first.id, weight: 82_500, reps: 6 });
    await deleteSet(services, { workoutId, setId: second.id });

    expect(await services.workouts.listSets(workoutId)).toEqual([
      { ...first, weight: 82_500, reps: 6 },
    ]);
  });

  it.each([
    [{ weight: -1, reps: 5 }],
    [{ weight: 1.5, reps: 5 }],
    [{ weight: 500_001, reps: 5 }],
    [{ weight: 0, reps: 0 }],
    [{ weight: 0, reps: 101 }],
  ])('odrzuca serię %j', async (set) => {
    const { services, workoutId, entryId } = await setup();
    expect(code(await addSet(services, { workoutId, entryId, ...set }))).toBe('SET_INVALID');
    expect(await services.workouts.listSets(workoutId)).toEqual([]);
  });

  it('ćwiczenie spoza planu: dodanie bez celu, bez powtórek; usunięcie tylko bez serii', async () => {
    const { services, workoutId } = await setup();
    const extra = value(await addWorkoutExercise(services, { workoutId, exerciseId: 'lydki' }));
    expect(extra).not.toHaveProperty('target');
    expect(code(await addWorkoutExercise(services, { workoutId, exerciseId: 'lydki' }))).toBe(
      'ENTRY_DUPLICATE',
    );

    const ref = { workoutId, entryId: extra.id };
    const set = value(await addSet(services, { ...ref, weight: 40_000, reps: 15 }));
    expect(code(await removeWorkoutExercise(services, ref))).toBe('ENTRY_HAS_SETS');
    await deleteSet(services, { workoutId, setId: set.id });
    expect(code(await removeWorkoutExercise(services, ref))).toBe('ok');
    expect((await services.workouts.getActive())?.entries).toHaveLength(2);
  });

  it('zakończenie wymaga serii i zamyka trening na zmiany', async () => {
    const { services, workoutId, entryId } = await setup();
    expect(code(await finishWorkout(services, { workoutId }))).toBe('WORKOUT_EMPTY');
    await addSet(services, { workoutId, entryId, weight: 80_000, reps: 8 });

    const finished = value(await finishWorkout(services, { workoutId }));

    expect(finished.finishedAt).toBeGreaterThan(finished.startedAt);
    expect(await services.workouts.getActive()).toBeUndefined();
    expect(code(await addSet(services, { workoutId, entryId, weight: 0, reps: 1 }))).toBe(
      'WORKOUT_NOT_ACTIVE',
    );
    expect(code(await discardWorkout(services, { workoutId }))).toBe('WORKOUT_NOT_ACTIVE');
  });

  it('US-10.8: w zakończonym treningu poprawia i usuwa serie, ale nie ostatnią', async () => {
    const { services, workoutId, entryId } = await setup();
    const first = value(await addSet(services, { workoutId, entryId, weight: 80_000, reps: 8 }));
    const second = value(await addSet(services, { workoutId, entryId, weight: 80_000, reps: 7 }));
    expect(code(await deleteFinishedWorkout(services, { workoutId }))).toBe('WORKOUT_NOT_FOUND');
    await finishWorkout(services, { workoutId });

    await updateSet(services, { workoutId, setId: first.id, weight: 85_000, reps: 8 });
    expect(code(await deleteSet(services, { workoutId, setId: second.id }))).toBe('ok');
    expect(code(await deleteSet(services, { workoutId, setId: first.id }))).toBe('WORKOUT_EMPTY');
    expect(await services.workouts.listSets(workoutId)).toEqual([{ ...first, weight: 85_000 }]);

    expect(code(await deleteFinishedWorkout(services, { workoutId }))).toBe('ok');
    expect(await services.workouts.list()).toEqual([]);
    expect(await services.workouts.listSetsByExercise('przysiad')).toEqual([]);
  });

  it('porzucenie usuwa trening i jego serie', async () => {
    const { services, workoutId, entryId } = await setup();
    await addSet(services, { workoutId, entryId, weight: 80_000, reps: 8 });
    await discardWorkout(services, { workoutId });
    expect(await services.workouts.list()).toEqual([]);
    expect(await services.workouts.listSetsByExercise('przysiad')).toEqual([]);
  });
});
