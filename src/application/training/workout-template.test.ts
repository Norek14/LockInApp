import { describe, expect, it } from 'vitest';
import { anExercise } from '../testing/fixtures';
import { createTestServices } from '../testing/test-services';
import {
  archiveTemplate,
  moveTemplateUp,
  restoreTemplate,
  saveTemplate,
  type SaveTemplateCommand,
} from './workout-template';

const squat = { exerciseId: 'przysiad', target: { sets: 3, repMin: 6, repMax: 10 } };
const curl = { exerciseId: 'uginanie', target: { sets: 3, repMin: 10, repMax: 15 } };

async function setup() {
  const services = createTestServices();
  for (const id of ['przysiad', 'uginanie']) await services.exercises.save(anExercise({ id }));
  const save = async (command: SaveTemplateCommand) => {
    const result = await saveTemplate(services, command);
    if (!result.ok) throw new Error(result.error.message);
    return result.value;
  };
  const names = async () => (await services.workoutTemplates.list()).map((t) => t.name);
  return { services, save, names };
}

describe('plan treningowy (US-10.4)', () => {
  it('„Dół A” ma ćwiczenia w podanej kolejności, z celem; kolejny trafia na koniec', async () => {
    const { save, names } = await setup();
    const lower = await save({ name: ' Dół A ', exercises: [squat, curl] });
    await save({ name: 'Góra A', exercises: [curl] });

    expect(lower.name).toBe('Dół A');
    expect(lower.exercises).toMatchObject([squat, curl]);
    expect(await names()).toEqual(['Dół A', 'Góra A']);
  });

  it('edycja zmienia kolejność i cele, zachowuje miejsce w planie i id ćwiczeń', async () => {
    const { save } = await setup();
    const before = await save({ name: 'Dół A', exercises: [squat, curl] });
    const after = await save({
      id: before.id,
      name: 'Dół',
      exercises: [curl, { ...squat, target: { sets: 4, repMin: 5, repMax: 5 } }],
    });

    expect(after).toMatchObject({ id: before.id, position: before.position, name: 'Dół' });
    expect(after.exercises.map((e) => e.id)).toEqual([
      before.exercises[1]?.id,
      before.exercises[0]?.id,
    ]);
    expect(after.exercises[1]?.target.sets).toBe(4);
  });

  it.each([
    [{ name: ' ' }, 'Podaj nazwę treningu'],
    [{ exercises: [] }, 'Dodaj co najmniej jedno ćwiczenie'],
    [{ exercises: [squat, squat] }, 'To samo ćwiczenie jest w treningu dwa razy'],
    [
      { exercises: [{ ...squat, target: { sets: 3, repMin: 12, repMax: 8 } }] },
      'Niepoprawna liczba serii lub powtórzeń',
    ],
    [{ exercises: [{ ...squat, exerciseId: 'brak' }] }, 'Trening zawiera nieznane ćwiczenie'],
    [{ id: 'brak' }, 'Nie znaleziono treningu w planie'],
  ])('odrzuca %j', async (change, message) => {
    const { services, names } = await setup();
    const result = await saveTemplate(services, { name: 'Dół A', exercises: [squat], ...change });
    expect(result.ok || result.error.message).toBe(message);
    expect(await names()).toEqual([]);
  });

  it('przesuwa w górę z pominięciem zarchiwizowanych; pierwszy zostaje', async () => {
    const { services, save, names } = await setup();
    const a = await save({ name: 'A', exercises: [squat] });
    const b = await save({ name: 'B', exercises: [squat] });
    const c = await save({ name: 'C', exercises: [squat] });
    await archiveTemplate(services, { templateId: b.id });

    await moveTemplateUp(services, { templateId: c.id });
    expect(await names()).toEqual(['C', 'A']);
    await moveTemplateUp(services, { templateId: c.id });
    expect(await names()).toEqual(['C', 'A']);

    await restoreTemplate(services, { templateId: b.id });
    expect(await names()).toEqual(['C', 'B', 'A']);
    expect(a.position).toBe(0);
  });
});
