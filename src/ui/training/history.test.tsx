// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { anExercise, aWorkout, aWorkoutSet } from '../../application/testing/fixtures';
import { START_WORKOUT_NAME } from '../../domain/training';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1, 12);

async function setup(path: string) {
  const services = createDexieTestServices();
  await services.exercises.save(anExercise({ id: 'lawka', name: 'Wyciskanie', muscle: 'chest' }));
  const sessions = [
    { id: 'start', name: START_WORKOUT_NAME, sets: [[60, 5]] },
    {
      id: 'a',
      name: 'Góra A',
      sets: [
        [50, 10],
        [50, 12],
      ],
    },
    { id: 'b', name: 'Góra B', sets: [[55, 8]] },
    { id: 'trwa', name: 'Trwa', sets: [[90, 1]] },
  ] as const;
  for (const [i, { id, name, sets }] of sessions.entries()) {
    const startedAt = T0 + i * DAY;
    await services.workouts.save(
      aWorkout({
        id,
        name,
        startedAt,
        ...(id !== 'trwa' && { finishedAt: startedAt + 1 }),
        entries: [{ id: `e-${id}`, exerciseId: 'lawka' }],
      }),
    );
    for (const [n, [kg, reps]] of sets.entries()) {
      await services.workouts.saveSet(
        aWorkoutSet({
          id: `${id}-${String(n)}`,
          workoutId: id,
          entryId: `e-${id}`,
          exerciseId: 'lawka',
          weight: kg * 1000,
          reps,
          createdAt: startedAt + n,
        }),
      );
    }
  }
  const router = createMemoryRouter(buildRoutes(defaultScreens), { initialEntries: [path] });
  render(
    <ServicesContext value={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ServicesContext>,
  );
  return { services, router, user: userEvent.setup() };
}

const texts = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((li) => li.textContent);

describe('Historia i rekordy (US-10.8)', () => {
  it('ćwiczenie: serie od najnowszego i rekordy, bez trwającego; poprawka zmienia rekord', async () => {
    const { router, user } = await setup('/silownia/cwiczenia/lawka');
    expect(texts(await screen.findByRole('list', { name: 'Historia' }))).toEqual([
      '55 kg × 803.12.2026 · Góra B',
      '50 kg × 10, 1202.12.2026 · Góra A',
      '60 kg × 501.12.2026 · Wynik startowy',
    ]);
    expect(texts(screen.getByRole('list', { name: 'Najwięcej powtórzeń przy ciężarze' }))).toEqual([
      '60 kg5 powt.01.12.2026',
      '55 kg8 powt.03.12.2026',
      '50 kg12 powt.02.12.2026',
    ]);

    await user.click(screen.getByRole('link', { name: /Góra B/ }));
    await user.click(await screen.findByRole('button', { name: 'Popraw serię 1: 55 kg × 8' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Popraw serię' }));
    await user.clear(sheet.getByLabelText('Ciężar (kg)'));
    await user.type(sheet.getByLabelText('Ciężar (kg)'), '65');
    await user.click(sheet.getByRole('button', { name: 'Zapisz zmianę' }));
    await screen.findByRole('button', { name: 'Popraw serię 1: 65 kg × 8' });

    await user.click(screen.getByRole('link', { name: 'Wróć' }));
    expect(router.state.location.pathname).toBe('/silownia/cwiczenia/lawka');
    const records = await screen.findByRole('region', { name: 'Rekordy' });
    expect(within(records).getByText('65 kg × 8')).toBeInTheDocument();
  });

  it('US-10.13: dodaje koszykówkę, pokazuje ją w historii i bilansie, usuwa', async () => {
    const { services, router, user } = await setup('/silownia/trening/aktywnosc/nowa');
    await user.selectOptions(await screen.findByLabelText('Rodzaj'), 'Koszykówka');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByText('Podaj czas')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Czas (min)'), '90');
    await user.type(screen.getByLabelText('Notatka'), 'mecz');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByText('Dodano aktywność')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Plan' }));
    await user.click(await screen.findByRole('link', { name: 'Bilans partii w tygodniu' }));
    expect(texts(await screen.findByRole('list', { name: 'Koszykówka i tlen' }))).toEqual([
      'Koszykówka90 min',
    ]);

    await router.navigate('/silownia/trening/historia');
    const entry = await screen.findByRole('link', { name: /Koszykówka/ });
    expect(entry).toHaveTextContent('90 min · mecz');
    await user.click(entry);
    await user.click(await screen.findByRole('button', { name: 'Usuń aktywność' }));
    const confirm = within(screen.getByRole('dialog', { name: 'Usunąć aktywność?' }));
    await user.click(confirm.getByRole('button', { name: 'Usuń' }));
    expect(await screen.findByText('Usunięto aktywność')).toBeInTheDocument();
    expect(await services.activities.list()).toEqual([]);
  });

  it('lista treningów bez wyników startowych; usunięcie po potwierdzeniu', async () => {
    const { services, user } = await setup('/silownia/trening/historia');
    expect(texts(await screen.findByRole('list', { name: 'Zakończone treningi' }))).toEqual([
      'Góra B1 ćwiczenie · 1 seria03.12.2026',
      'Góra A1 ćwiczenie · 2 serie02.12.2026',
    ]);

    await user.click(screen.getByRole('link', { name: /Góra A/ }));
    await user.click(await screen.findByRole('button', { name: 'Usuń trening' }));
    const confirm = within(screen.getByRole('dialog', { name: 'Usunąć trening?' }));
    await user.click(confirm.getByRole('button', { name: 'Usuń' }));

    expect(await screen.findByText('Usunięto trening')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /Góra A/ })).not.toBeInTheDocument();
    });
    expect(await services.workouts.listSets('a')).toEqual([]);
  });
});
