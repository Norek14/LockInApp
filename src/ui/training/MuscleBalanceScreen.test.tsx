// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, it } from 'vitest';
import {
  anExercise,
  aWorkout,
  aWorkoutSet,
  aWorkoutTemplate,
} from '../../application/testing/fixtures';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

it('US-10.9: wykonane i zaplanowane serie; partie bez serii widać od razu', async () => {
  const now = Date.UTC(2026, 11, 23, 12);
  const services = createDexieTestServices({ clock: { now: () => now } });
  await services.exercises.save(anExercise({ id: 'przysiad', muscle: 'quads' }));
  await services.exercises.save(anExercise({ id: 'lawka', muscle: 'chest' }));
  await services.workoutTemplates.save(
    aWorkoutTemplate({
      exercises: [{ id: 't', exerciseId: 'przysiad', target: { sets: 3, repMin: 6, repMax: 10 } }],
    }),
  );
  await services.workouts.save(aWorkout({ id: 'w', startedAt: now }));
  await services.workouts.saveSet(aWorkoutSet({ workoutId: 'w', exerciseId: 'przysiad' }));
  await services.workouts.saveSet(aWorkoutSet({ workoutId: 'w', exerciseId: 'lawka' }));
  const router = createMemoryRouter(buildRoutes(defaultScreens), {
    initialEntries: ['/silownia/plan'],
  });
  render(
    <ServicesContext value={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ServicesContext>,
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole('link', { name: 'Bilans partii w tygodniu' }));

  const list = within(await screen.findByRole('list', { name: 'Serie na partię' }));
  expect(list.getByText('Czworogłowe').closest('li')).toHaveTextContent('1 z 3 serii');
  expect(list.getByText('Klatka').closest('li')).toHaveTextContent('1 seria poza planem');
  expect(list.getByText('Łydki').closest('li')).toHaveTextContent('Brak serii');

  await user.click(screen.getByRole('button', { name: 'Poprzedni' }));
  await waitFor(() => {
    expect(screen.getByText('Czworogłowe').closest('li')).toHaveTextContent('0 z 3 serii');
  });
});
