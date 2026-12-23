// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { anExercise } from '../../application/testing/fixtures';
import type { Exercise } from '../../domain/model';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

async function renderApp(exercises: Exercise[] = [], path = '/silownia/cwiczenia') {
  const services = createDexieTestServices();
  for (const exercise of exercises) await services.exercises.save(exercise);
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

const CATALOG = [
  anExercise({ id: 'pulldown', name: 'Lat pulldown', muscle: 'back' }),
  anExercise({ id: 'lawka', name: 'Wyciskanie leżąc', muscle: 'chest', note: 'Bark: wolno' }),
];

describe('Katalog ćwiczeń (US-10.3)', () => {
  it('dodaje ćwiczenie z wynikiem startowym, który widać na liście', async () => {
    const { user } = await renderApp();
    await user.click(await screen.findByRole('link', { name: 'Dodaj pierwsze' }));

    await user.type(await screen.findByLabelText('Nazwa'), 'Lat pulldown');
    await user.selectOptions(screen.getByLabelText('Partia'), 'Plecy');
    await user.selectOptions(screen.getByLabelText('Ruch'), 'Ściąganie z góry i podciąganie');
    await user.type(screen.getByLabelText('Ciężar (kg)'), '52,5');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(
      await screen.findByText('Podaj ciężar i powtórzenia albo zostaw oba pola puste'),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('Powtórzenia'), '10');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Dodano ćwiczenie')).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Plecy' });
    expect(within(list).getByRole('listitem')).toHaveTextContent('Lat pulldown52,5 kg × 10');
  });

  it('filtruje po partii; edycja wraca do przefiltrowanej listy', async () => {
    const { router, user } = await renderApp(CATALOG);
    await user.click(await screen.findByRole('button', { name: 'Klatka' }));
    expect(screen.queryByText('Lat pulldown')).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Wyciskanie leżąc/ }));
    await user.click(await screen.findByRole('link', { name: 'Edytuj ćwiczenie' }));
    const note = await screen.findByLabelText('Notatka');
    expect(note).toHaveValue('Bark: wolno');
    // Wynik startowy ma sens tylko przy dodawaniu.
    expect(screen.queryByLabelText('Ciężar (kg)')).not.toBeInTheDocument();
    await user.clear(note);
    await user.type(note, 'Bark: do połowy');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Bark: do połowy')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/silownia/cwiczenia/lawka');
    await user.click(screen.getByRole('link', { name: 'Wróć' }));
    expect(router.state.location.search).toBe('?partia=chest');
  });

  it('archiwizuje i przywraca z Archiwum', async () => {
    const { user } = await renderApp(CATALOG, '/silownia/cwiczenia/pulldown/edycja');
    const button = await screen.findByRole('button', { name: 'Archiwizuj ćwiczenie' });
    await waitFor(() => {
      expect(button).toBeEnabled();
    });
    await user.click(button);
    expect(await screen.findByText('Zarchiwizowano: Lat pulldown')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Wyciskanie leżąc/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Lat pulldown/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Więcej' }));
    await user.click(await screen.findByRole('link', { name: /Archiwum/ }));
    const list = await screen.findByRole('list', { name: 'Ćwiczenia' });
    await user.click(within(list).getByRole('button', { name: 'Przywróć: Lat pulldown' }));
    expect(await screen.findByText('Brak zarchiwizowanych ćwiczeń')).toBeInTheDocument();
  });
});
