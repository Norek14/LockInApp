import { describe, expect, it } from 'vitest';
import { START_WORKOUT_NAME } from '../../domain/training';
import {
  anActivity,
  anExercise,
  aWorkout,
  aWorkoutSet,
  aWorkoutTemplate,
} from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import { getWeeklyBalance } from './weekly-balance';

describe('bilans partii w tygodniu (US-10.9)', () => {
  it('liczy serie od poniedziałku do niedzieli czasu polskiego, bez wyników startowych', async () => {
    const services = createTestServices();
    await services.exercises.save(anExercise({ id: 'przysiad', muscle: 'quads' }));
    await services.exercises.save(anExercise({ id: 'lawka', muscle: 'chest', archivedAt: 1 }));
    const target = { sets: 3, repMin: 6, repMax: 10 };
    await services.workoutTemplates.save(
      aWorkoutTemplate({ exercises: [{ id: 't1', exerciseId: 'przysiad', target }] }),
    );
    await services.workoutTemplates.save(
      aWorkoutTemplate({
        archivedAt: 1,
        exercises: [{ id: 't2', exerciseId: 'przysiad', target }],
      }),
    );
    // Tydzień 21–27.12.2026; zimą Warszawa = UTC+1.
    for (const [id, startedAt, exerciseId, name] of [
      ['niedziela przed', Date.UTC(2026, 11, 20, 22, 59), 'przysiad', 'Dół'],
      ['poniedzialek', Date.UTC(2026, 11, 20, 23, 0), 'przysiad', 'Dół'],
      ['niedziela', Date.UTC(2026, 11, 27, 22, 59), 'lawka', 'Góra'],
      ['startowy', Date.UTC(2026, 11, 22), 'lawka', START_WORKOUT_NAME],
    ] as const) {
      await services.workouts.save(aWorkout({ id, startedAt, name }));
      await services.workouts.saveSet(aWorkoutSet({ workoutId: id, exerciseId }));
    }

    await services.activities.save(anActivity({ date: '2026-12-20' }));
    await services.activities.save(anActivity({ date: '2026-12-21', minutes: 90 }));
    await services.activities.save(anActivity({ date: '2026-12-27', minutes: 60 }));

    const { muscles, templateCount, activities } = await getWeeklyBalance(services, '2026-12-21');

    expect(templateCount).toBe(1);
    expect(activities).toEqual([{ kind: 'basketball', minutes: 150 }]);
    expect(muscles).toHaveLength(10);
    expect(muscles.filter((m) => m.planned + m.done > 0)).toEqual([
      { muscle: 'chest', planned: 0, done: 1 },
      { muscle: 'quads', planned: 3, done: 1 },
    ]);
  });
});
