// @vitest-environment jsdom
import '../../test/dom';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { AppServices } from '../../application/services';
import { anExercise, aWorkoutSet } from '../../application/testing/fixtures';
import { saveTemplate } from '../../application/training/workout-template';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

function renderScreen(services: AppServices) {
  const router = createMemoryRouter(buildRoutes(defaultScreens), {
    initialEntries: ['/silownia/trening'],
  });
  render(
    <ServicesContext value={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ServicesContext>,
  );
}

async function setup(overrides: Partial<AppServices> = {}) {
  let now = 1000;
  const services = createDexieTestServices({ clock: { now: () => ++now }, ...overrides });
  await services.exercises.save(
    anExercise({ id: 'przysiad', name: 'Przysiad', note: 'Bark: wąski chwyt' }),
  );
  await services.exercises.save(anExercise({ id: 'lydki', name: 'Łydki', weightStep: 5000 }));
  for (const [name, exerciseId] of [
    ['Dół A', 'przysiad'],
    ['Dół B', 'lydki'],
  ] as const) {
    await saveTemplate(services, {
      name,
      exercises: [{ exerciseId, target: { sets: 2, repMin: 6, repMax: 10 } }],
    });
  }
  renderScreen(services);
  return { services, user: userEvent.setup() };
}

const card = (name: string) => within(screen.getByRole('listitem', { name }));

describe('Zapis treningu (US-10.5)', () => {
  it('zapisuje serie z podpowiedzią poprzedniej, kończy i proponuje następny z planu', async () => {
    const release = vi.fn();
    const { services, user } = await setup({
      wakeLock: { isSupported: () => true, keepAwake: () => release },
    });
    expect(await screen.findByRole('heading', { name: 'Dół A' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Zacznij trening' }));

    expect(await screen.findByText('Bark: wąski chwyt')).toBeInTheDocument();
    const weight = card('Przysiad').getByLabelText('Ciężar (kg)');
    await user.clear(weight);
    await user.type(weight, '80');
    await user.click(card('Przysiad').getByRole('button', { name: 'Więcej – Powtórzenia' }));
    await user.click(card('Przysiad').getByRole('button', { name: 'Więcej – Powtórzenia' }));
    await user.click(card('Przysiad').getByRole('button', { name: 'Zapisz serię 1' }));

    await card('Przysiad').findByRole('button', { name: 'Popraw serię 1: 80 kg × 8' });
    expect(card('Przysiad').getByLabelText('Ciężar (kg)')).toHaveValue('80');
    expect(card('Przysiad').getByLabelText('Powtórzenia')).toHaveValue('8');
    await user.click(card('Przysiad').getByRole('button', { name: 'Więcej – Ciężar (kg)' }));
    await user.click(card('Przysiad').getByRole('button', { name: 'Zapisz serię 2' }));
    await card('Przysiad').findByRole('button', { name: 'Popraw serię 2: 82,5 kg × 8' });
    expect(card('Przysiad').getByLabelText('Zrobione')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Zakończ trening' }));
    expect(await screen.findByText('Zapisano trening: 2 serie')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Dół B' })).toBeInTheDocument();
    // Sprzątanie efektu może się wykonać chwilę po zmianie ekranu.
    await waitFor(() => {
      expect(release).toHaveBeenCalled();
    });
    expect((await services.workouts.list())[0]?.finishedAt).toBeDefined();
  });

  it('po ponownym otwarciu aplikacji wraca do treningu z zapisanymi seriami', async () => {
    const { services, user } = await setup();
    await user.click(await screen.findByRole('button', { name: 'Zacznij trening' }));
    await user.click(await screen.findByRole('button', { name: 'Zapisz serię 1' }));
    await screen.findByRole('button', { name: 'Popraw serię 1: 0 kg × 6' });
    cleanup();

    renderScreen(services);

    expect(await screen.findByRole('heading', { name: 'Dół A' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Popraw serię 1: 0 kg × 6' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zapisz serię 2' })).toBeInTheDocument();
  });

  it('poprawia i usuwa serię; niepełny trening kończy po potwierdzeniu', async () => {
    const { services, user } = await setup();
    await user.click(await screen.findByRole('button', { name: 'Zacznij trening' }));
    await user.click(await screen.findByRole('button', { name: 'Zapisz serię 1' }));
    await user.click(await screen.findByRole('button', { name: /^Popraw serię 1/ }));
    let sheet = within(screen.getByRole('dialog', { name: 'Popraw serię' }));
    await user.click(sheet.getByRole('button', { name: 'Więcej – Powtórzenia' }));
    await user.click(sheet.getByRole('button', { name: 'Zapisz zmianę' }));
    await screen.findByRole('button', { name: 'Popraw serię 1: 0 kg × 7' });

    await user.click(screen.getByRole('button', { name: 'Zapisz serię 2' }));
    await user.click(await screen.findByRole('button', { name: /^Popraw serię 2/ }));
    sheet = within(screen.getByRole('dialog', { name: 'Popraw serię' }));
    await user.click(sheet.getByRole('button', { name: 'Usuń serię' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^Popraw serię 2/ })).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Zakończ trening' }));
    const confirm = screen.getByRole('dialog', { name: 'Zakończyć trening?' });
    expect(confirm).toHaveAccessibleDescription(
      'Do planu brakuje: 1 seria. Zapisane serie zostają.',
    );
    await user.click(within(confirm).getByRole('button', { name: 'Zakończ' }));
    expect(await screen.findByText('Zapisano trening: 1 seria')).toBeInTheDocument();
    expect(await services.workouts.getActive()).toBeUndefined();
  });

  it('US-10.12: blokada z edycji ćwiczenia zatrzymuje podpowiadany ciężar', async () => {
    const { services, user } = await setup();
    for (const id of ['s1', 's2']) {
      await services.workouts.saveSet(
        aWorkoutSet({ id, exerciseId: 'przysiad', weight: 80_000, reps: 10, createdAt: 1 }),
      );
    }
    await user.click(await screen.findByRole('button', { name: 'Zacznij trening' }));
    expect(await screen.findByText('Czas dołożyć: 82,5 kg × 6')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Ćwiczenia' }));
    await user.click(await screen.findByRole('link', { name: /Przysiad/ }));
    await user.click(await screen.findByRole('link', { name: 'Edytuj ćwiczenie' }));
    await user.click(await screen.findByLabelText(/Nie proponuj większego ciężaru/));
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    await screen.findByRole('link', { name: 'Edytuj ćwiczenie' });

    await user.click(screen.getByRole('link', { name: 'Trening' }));
    expect(await screen.findByText('Bez dokładania: zostań przy 80 kg')).toBeInTheDocument();
    expect(card('Przysiad').getByLabelText('Ciężar (kg)')).toHaveValue('80');
  });

  it('US-10.6: „Zajęte” → zamiennik z własnym wynikiem albo „Zrób później”', async () => {
    const { services, user } = await setup();
    await services.exercises.save(anExercise({ id: 'suwnica', name: 'Suwnica' }));
    await services.workouts.saveSet(
      aWorkoutSet({ exerciseId: 'suwnica', weight: 120_000, reps: 9, createdAt: 1 }),
    );
    await user.click(await screen.findByRole('button', { name: 'Zacznij trening' }));
    // Jedyne ćwiczenie jest zarazem ostatnie — nie ma na co przesunąć.
    await user.click(await screen.findByRole('button', { name: 'Zajęte' }));
    let sheet = within(screen.getByRole('dialog', { name: 'Zajęte: Przysiad' }));
    expect(sheet.queryByRole('button', { name: 'Zrób później' })).not.toBeInTheDocument();
    await user.click(await sheet.findByRole('button', { name: /^Suwnica/ }));

    await screen.findByText('zamiast: Przysiad');
    expect(card('Suwnica').getByLabelText('Ciężar (kg)')).toHaveValue('120');
    expect(card('Suwnica').getByLabelText('Powtórzenia')).toHaveValue('9');

    await user.click(screen.getByRole('button', { name: 'Dodaj ćwiczenie' }));
    await user.click(screen.getByRole('button', { name: /^Łydki/ }));
    await screen.findByRole('listitem', { name: 'Łydki' });
    await user.click(screen.getByRole('button', { name: /^Suwnica/ }));
    await user.click(card('Suwnica').getByRole('button', { name: 'Zajęte' }));
    sheet = within(screen.getByRole('dialog', { name: 'Zajęte: Suwnica' }));
    await user.click(sheet.getByRole('button', { name: 'Zrób później' }));

    await waitFor(async () => {
      const entries = (await services.workouts.getActive())?.entries;
      expect(entries?.map((e) => e.exerciseId)).toEqual(['lydki', 'suwnica']);
    });
    expect(await card('Łydki').findByLabelText('Ciężar (kg)')).toBeInTheDocument();
  });

  it('US-10.7: po pełnych seriach proponuje większy ciężar, inaczej każe zostać', async () => {
    const { services, user } = await setup();
    const lastTime = async (exerciseId: string, reps: number[]) => {
      for (const [i, r] of reps.entries()) {
        await services.workouts.saveSet(
          aWorkoutSet({ workoutId: 'w', exerciseId, weight: 50_000, reps: r, createdAt: i + 1 }),
        );
      }
    };
    await lastTime('przysiad', [10, 10]);
    await lastTime('lydki', [10, 9]);
    await user.click(await screen.findByRole('button', { name: 'Zacznij trening' }));

    expect(await screen.findByText('Ostatnio: 50 kg × 10, 10')).toBeInTheDocument();
    expect(screen.getByText('Czas dołożyć: 52,5 kg × 6')).toBeInTheDocument();
    expect(card('Przysiad').getByLabelText('Ciężar (kg)')).toHaveValue('52,5');
    expect(card('Przysiad').getByLabelText('Powtórzenia')).toHaveValue('6');

    await user.click(card('Przysiad').getByRole('button', { name: 'Zapisz serię 1' }));
    await screen.findByRole('button', { name: /^Popraw serię 1/ });
    await user.click(screen.getByRole('button', { name: 'Zakończ trening' }));
    await user.click(await screen.findByRole('button', { name: 'Zakończ' }));
    await screen.findByRole('heading', { name: 'Dół B' });
    await user.click(screen.getByRole('button', { name: 'Zacznij trening' }));
    expect(await screen.findByText('Zostań przy 50 kg, aż zrobisz 2 × 10')).toBeInTheDocument();
    expect(card('Łydki').getByLabelText('Ciężar (kg)')).toHaveValue('50');
  });

  it('bez planu: dodaje ćwiczenie w trakcie; porzucenie usuwa trening', async () => {
    const { services, user } = await setup();
    await user.click(await screen.findByRole('button', { name: 'Zacznij bez planu' }));
    await user.click(await screen.findByRole('button', { name: 'Dodaj ćwiczenie' }));
    await user.click(screen.getByRole('button', { name: /^Łydki/ }));
    await user.click(await screen.findByRole('button', { name: 'Więcej – Ciężar (kg)' }));
    await user.click(screen.getByRole('button', { name: 'Zapisz serię 1' }));
    await screen.findByRole('button', { name: 'Popraw serię 1: 5 kg × 10' });

    await user.click(screen.getByRole('button', { name: 'Porzuć trening' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Porzucić trening?' })).getByRole('button', {
        name: 'Porzuć',
      }),
    );
    expect(await screen.findByRole('button', { name: 'Zacznij trening' })).toBeInTheDocument();
    expect(await services.workouts.list()).toEqual([]);
  });
});
