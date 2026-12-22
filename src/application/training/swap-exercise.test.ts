import { describe, expect, it } from 'vitest';
import type { DomainError } from '../../domain/shared/domain-error';
import type { Result } from '../../domain/shared/result';
import { anExercise, aWorkoutSet } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { listAlternatives, postponeWorkoutExercise, swapWorkoutExercise } from './swap-exercise';
import { addSet, startWorkout } from './workout';
import { saveTemplate } from './workout-template';

function value<T>(result: Result<T, DomainError>): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}
const target = { sets: 3, repMin: 8, repMax: 12 };

async function setup() {
  const services = createTestServices();
  for (const exercise of [
    anExercise({ id: 'pulldown', name: 'Lat pulldown' }),
    anExercise({ id: 'guma', name: 'Podciąganie z gumą' }),
    anExercise({ id: 'drazek', name: 'Drążek' }),
    anExercise({ id: 'maszyna', name: 'Maszyna' }),
    anExercise({ id: 'stare', name: 'Stare', archivedAt: 1 }),
    anExercise({ id: 'lawka', name: 'Ławka', pattern: 'horizontal_push' }),
  ]) {
    await services.exercises.save(exercise);
  }
  const template = value(
    await saveTemplate(services, {
      name: 'Góra A',
      exercises: [
        { exerciseId: 'pulldown', target },
        { exerciseId: 'lawka', target },
      ],
    }),
  );
  const workout = value(await startWorkout(services, { templateId: template.id }));
  const ref = { workoutId: workout.id, entryId: workout.entries[0]?.id ?? '' };
  const entries = async () => (await services.workouts.getActive())?.entries ?? [];
  return { services, template, ref, entries };
}

describe('zajęta maszyna (US-10.6)', () => {
  it('zamienniki: ten sam ruch, ostatnio używane na górze, bez archiwum i ćwiczeń z treningu', async () => {
    const { services, ref } = await setup();
    await services.workouts.saveSet(
      aWorkoutSet({ workoutId: 'w1', exerciseId: 'maszyna', createdAt: 5 }),
    );
    await services.workouts.saveSet(
      aWorkoutSet({ workoutId: 'w2', exerciseId: 'guma', createdAt: 9, weight: 0, reps: 7 }),
    );

    const rows = await listAlternatives(services, ref);

    expect(rows.map((r) => r.exercise.id)).toEqual(['guma', 'maszyna', 'drazek']);
    expect(rows[0]?.last).toMatchObject({ weight: 0, reps: 7 });
  });

  it('zamiana: serie idą pod zamiennik, szablon bez zmian', async () => {
    const { services, template, ref, entries } = await setup();
    value(await swapWorkoutExercise(services, { ...ref, exerciseId: 'guma' }));
    const set = value(await addSet(services, { ...ref, weight: 0, reps: 8 }));

    expect((await entries())[0]).toEqual({
      id: ref.entryId,
      exerciseId: 'guma',
      replacesExerciseId: 'pulldown',
      target,
    });
    expect(set.exerciseId).toBe('guma');
    expect(await services.workoutTemplates.getById(template.id)).toEqual(template);
  });

  it('kolejna zamiana pamięta ćwiczenie z planu, a powrót do niego usuwa ślad', async () => {
    const { services, ref, entries } = await setup();
    value(await swapWorkoutExercise(services, { ...ref, exerciseId: 'guma' }));
    value(await swapWorkoutExercise(services, { ...ref, exerciseId: 'drazek' }));
    expect((await entries())[0]?.replacesExerciseId).toBe('pulldown');

    value(await swapWorkoutExercise(services, { ...ref, exerciseId: 'pulldown' }));
    expect((await entries())[0]).toEqual({ id: ref.entryId, exerciseId: 'pulldown', target });
  });

  it('po 1 z 3 serii: zrobiona zostaje przy pulldown, zamiennik dostaje 2', async () => {
    const { services, ref, entries } = await setup();
    const set = value(await addSet(services, { ...ref, weight: 50_000, reps: 10 }));
    const swapped = value(await swapWorkoutExercise(services, { ...ref, exerciseId: 'guma' }));

    expect(await entries()).toMatchObject([
      { id: ref.entryId, exerciseId: 'pulldown', target: { sets: 1 } },
      { id: swapped.id, exerciseId: 'guma', target: { sets: 2 } },
      { exerciseId: 'lawka', target: { sets: 3 } },
    ]);
    expect(await services.workouts.listSets(ref.workoutId)).toEqual([set]);
  });

  it('nie zamienia na ćwiczenie, które już jest w treningu', async () => {
    const { services, ref } = await setup();
    const result = await swapWorkoutExercise(services, { ...ref, exerciseId: 'lawka' });
    expect(result.ok || result.error.code).toBe('ENTRY_DUPLICATE');
  });

  it('„Zrób później” przesuwa ćwiczenie na koniec', async () => {
    const { services, ref, entries } = await setup();
    value(await postponeWorkoutExercise(services, ref));
    expect((await entries()).map((e) => e.exerciseId)).toEqual(['lawka', 'pulldown']);
  });
});
