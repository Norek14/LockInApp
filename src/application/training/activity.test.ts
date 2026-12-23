import { describe, expect, it } from 'vitest';
import { createTestServices } from '../testing/test-services';
import { deleteActivity, saveActivity } from './activity';

const values = { kind: 'bike', date: '2026-12-23', minutes: '30', note: '' };
// 23.12.2026 23:30 w Warszawie.
const setup = () => createTestServices({ clock: { now: () => Date.UTC(2026, 11, 23, 22, 30) } });

describe('koszykówka i tlen (US-10.13)', () => {
  it('dodaje, poprawia i usuwa', async () => {
    const services = setup();
    const added = await saveActivity(services, { values });
    if (!added.ok) throw new Error(added.error.message);
    expect(added.value).toEqual({
      id: added.value.id,
      kind: 'bike',
      date: '2026-12-23',
      minutes: 30,
    });

    await saveActivity(services, {
      id: added.value.id,
      values: { ...values, minutes: '35', note: ' luźno ' },
    });
    expect(await services.activities.list()).toEqual([
      { ...added.value, minutes: 35, note: 'luźno' },
    ]);

    await deleteActivity(services, { activityId: added.value.id });
    expect(await services.activities.list()).toEqual([]);
  });

  it.each([
    [{ kind: '' }, 'Wybierz aktywność'],
    [{ date: '' }, 'Podaj datę'],
    [{ date: '2026-12-24' }, 'Data nie może być z przyszłości'],
    [{ minutes: '' }, 'Podaj czas'],
    [{ minutes: '1,5' }, 'Wpisz liczbę całkowitą'],
    [{ minutes: '0' }, 'Min. 1'],
  ])('odrzuca %j', async (change, message) => {
    const services = setup();
    const result = await saveActivity(services, { values: { ...values, ...change } });
    expect(result).toMatchObject({ ok: false, error: { message } });
    expect(await services.activities.list()).toEqual([]);
  });
});
