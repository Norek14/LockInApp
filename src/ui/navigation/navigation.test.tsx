// @vitest-environment jsdom
import '../../test/dom';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestServices } from '../../application/testing/test-services';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';
import { buildRoutes, type ScreenMap } from './routes';

async function renderApp(
  screens: ScreenMap = defaultScreens,
  initialPath = '/',
  services = createTestServices(),
) {
  const router = createMemoryRouter(buildRoutes(screens), { initialEntries: [initialPath] });
  render(
    <ServicesContext value={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ServicesContext>,
  );
  await screen.findByRole('heading', { level: 1 });
  return router;
}

const heading = () => screen.getByRole('heading', { level: 1 });
const tab = (name: string) => screen.getByRole('link', { name: new RegExp(`^${name}$`) });

describe('nawigacja', () => {
  it('startuje na Planie', async () => {
    await renderApp();
    expect(heading()).toHaveTextContent('Plan');
    expect(tab('Plan')).toHaveAttribute('aria-current', 'page');
  });

  it.each(['Spiżarnia', 'Przepisy', 'Zakupy', 'Więcej', 'Plan'])(
    'zakładka „%s” prowadzi do swojej sekcji',
    async (name) => {
      await renderApp(defaultScreens, '/zakupy');
      await userEvent.click(tab(name));
      expect(heading()).toHaveTextContent(name);
      expect(tab(name)).toHaveAttribute('aria-current', 'page');
    },
  );

  it('nieznana ścieżka przekierowuje na Plan', async () => {
    await renderApp(defaultScreens, '/nie-ma-takiej');
    expect(heading()).toHaveTextContent('Plan');
  });
});

describe('tryb Kuchnia / Siłownia (US-10.2)', () => {
  const tabNames = () =>
    within(screen.getByRole('navigation', { name: 'Główna nawigacja' }))
      .getAllByRole('link')
      .map((link) => link.textContent);
  const KITCHEN = ['Plan', 'Spiżarnia', 'Przepisy', 'Zakupy', 'Więcej'];
  const GYM = ['Trening', 'Plan', 'Ćwiczenia', 'Więcej'];

  it('przełącza zakładki; „Więcej” zostaje w trybie, z którego przyszliśmy', async () => {
    await renderApp();
    expect(tabNames()).toEqual(KITCHEN);

    await userEvent.click(screen.getByRole('link', { name: 'Przejdź do siłowni' }));
    expect(heading()).toHaveTextContent('Trening');
    expect(tabNames()).toEqual(GYM);

    await userEvent.click(tab('Więcej'));
    expect(tabNames()).toEqual(GYM);

    await userEvent.click(screen.getByRole('link', { name: 'Przejdź do kuchni' }));
    expect(heading()).toHaveTextContent('Plan');
    expect(tabNames()).toEqual(KITCHEN);
  });

  it('kolejne uruchomienie otwiera ostatni tryb, także na „Więcej”', async () => {
    const services = createTestServices();
    await renderApp(defaultScreens, '/silownia/cwiczenia', services);
    expect(await services.settings.get('appMode')).toBe('gym');
    cleanup();

    await renderApp(defaultScreens, '/', services);
    expect(heading()).toHaveTextContent('Trening');
    cleanup();

    await renderApp(defaultScreens, '/wiecej', services);
    await waitFor(() => {
      expect(tabNames()).toEqual(GYM);
    });
  });
});

describe('błąd ekranu', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function Broken(): never {
    throw new Error('awaria ekranu');
  }

  it('pokazuje „Coś poszło nie tak”, a pozostałe zakładki działają', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await renderApp({ ...defaultScreens, recipes: Broken });

    await userEvent.click(tab('Przepisy'));
    expect(screen.getByRole('alert')).toHaveTextContent('Coś poszło nie tak');
    expect(screen.getByRole('navigation', { name: 'Główna nawigacja' })).toBeVisible();

    await userEvent.click(tab('Spiżarnia'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(heading()).toHaveTextContent('Spiżarnia');
  });

  it('przycisk „Wróć” wraca do poprzedniego ekranu', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await renderApp({ ...defaultScreens, recipes: Broken });

    await userEvent.click(tab('Zakupy'));
    await userEvent.click(tab('Przepisy'));
    await userEvent.click(screen.getByRole('button', { name: 'Wróć' }));

    expect(heading()).toHaveTextContent('Zakupy');
  });

  it('„Wróć” bez historii prowadzi na Plan', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await renderApp({ ...defaultScreens, recipes: Broken }, '/przepisy');

    await userEvent.click(screen.getByRole('button', { name: 'Wróć' }));
    expect(heading()).toHaveTextContent('Plan');
  });
});
