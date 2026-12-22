// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { saveTemplate } from '../../application/training/workout-template';
import { anExercise } from '../../application/testing/fixtures';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

async function renderPlan(templates: string[] = []) {
  const services = createDexieTestServices();
  await services.exercises.save(anExercise({ id: 'przysiad', name: 'Przysiad', muscle: 'quads' }));
  await services.exercises.save(
    anExercise({ id: 'uginanie', name: 'Uginanie nóg', muscle: 'hamstrings' }),
  );
  for (const name of templates) {
    await saveTemplate(services, {
      name,
      exercises: [{ exerciseId: 'przysiad', target: { sets: 3, repMin: 6, repMax: 10 } }],
    });
  }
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
  return { services, user: userEvent.setup() };
}

const cards = async () =>
  within(await screen.findByRole('list', { name: 'Treningi w planie' }))
    .getAllByRole('heading', { level: 2 })
    .map((h) => h.textContent);

describe('Plan treningowy (US-10.4)', () => {
  it('układa „Dół A” z dwóch ćwiczeń, z celem i kolejnością', async () => {
    const { services, user } = await renderPlan();
    await user.click(await screen.findByRole('link', { name: 'Ułóż pierwszy' }));
    await user.type(await screen.findByLabelText('Nazwa'), 'Dół A');
    for (const name of [/Uginanie nóg/, /Przysiad/]) {
      await user.click(screen.getByRole('button', { name: 'Dodaj ćwiczenie' }));
      await user.click(
        within(screen.getByRole('dialog', { name: 'Wybierz ćwiczenie' })).getByRole('button', {
          name,
        }),
      );
    }
    await user.click(screen.getByRole('button', { name: 'Wyżej: Przysiad' }));
    const squat = within(screen.getByRole('listitem', { name: 'Przysiad' }));
    await user.click(squat.getByRole('button', { name: 'Więcej – serie' }));
    // „Do” schodzi do 7 i ciągnie za sobą „od” (było 8).
    for (let i = 0; i < 5; i++) {
      await user.click(squat.getByRole('button', { name: 'Mniej – powtórzenia do' }));
    }
    await user.click(screen.getByRole('button', { name: 'Zapisz trening' }));

    expect(await screen.findByText('Zapisano: Dół A')).toBeInTheDocument();
    expect(await cards()).toEqual(['Dół A']);
    expect(screen.getByText('4 × 7')).toBeInTheDocument();
    expect(screen.getByText('3 × 8–12')).toBeInTheDocument();
    const [template] = await services.workoutTemplates.list();
    expect(template?.exercises.map((e) => e.exerciseId)).toEqual(['przysiad', 'uginanie']);
  });

  it('bez ćwiczeń pokazuje błąd i zostawia formularz', async () => {
    const { user } = await renderPlan();
    await user.click(await screen.findByRole('link', { name: 'Dodaj trening' }));
    await user.type(await screen.findByLabelText('Nazwa'), 'Dół A');
    await user.click(screen.getByRole('button', { name: 'Zapisz trening' }));
    expect(await screen.findByText('Dodaj co najmniej jedno ćwiczenie')).toBeInTheDocument();
    expect(screen.getByLabelText('Nazwa')).toHaveValue('Dół A');
  });

  it('nowe ćwiczenie z okna wyboru trafia do treningu, a trening nie zapisuje się sam', async () => {
    const { services, user } = await renderPlan();
    await user.click(await screen.findByRole('link', { name: 'Dodaj trening' }));
    await user.type(await screen.findByLabelText('Nazwa'), 'Dół A');
    await user.click(screen.getByRole('button', { name: 'Dodaj ćwiczenie' }));
    await user.type(screen.getByLabelText('Szukaj ćwiczenia'), 'Łydki');
    await user.click(screen.getByRole('button', { name: 'Dodaj nowe ćwiczenie' }));
    const form = within(screen.getByRole('form', { name: 'Ćwiczenie' }));
    expect(form.getByLabelText('Nazwa')).toHaveValue('Łydki');
    await user.selectOptions(form.getByLabelText('Partia'), 'Łydki');
    await user.selectOptions(form.getByLabelText('Ruch'), 'Wspięcia na palce');
    await user.click(form.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByRole('listitem', { name: 'Łydki' })).toBeInTheDocument();
    expect(await services.workoutTemplates.list()).toEqual([]);
    expect(screen.getByRole('heading', { name: 'Nowy trening' })).toBeInTheDocument();
  });

  it('zmienia kolejność; archiwizuje i przywraca trening', async () => {
    const { user } = await renderPlan(['Góra A', 'Dół A']);
    await user.click(await screen.findByRole('button', { name: 'Przesuń wyżej: Dół A' }));
    await screen.findByRole('button', { name: 'Przesuń wyżej: Góra A' });
    expect(await cards()).toEqual(['Dół A', 'Góra A']);

    await user.click(screen.getByRole('link', { name: 'Edytuj: Dół A' }));
    await user.click(await screen.findByRole('button', { name: 'Archiwizuj trening' }));
    expect(await screen.findByText('Zarchiwizowano: Dół A')).toBeInTheDocument();
    expect(await cards()).toEqual(['Góra A']);

    await user.click(screen.getByRole('link', { name: 'Więcej' }));
    await user.click(await screen.findByRole('link', { name: /Archiwum/ }));
    const list = await screen.findByRole('list', { name: 'Treningi' });
    await user.click(within(list).getByRole('button', { name: 'Przywróć: Dół A' }));
    expect(await screen.findByText('Brak zarchiwizowanych treningów')).toBeInTheDocument();
  });
});
