// @vitest-environment jsdom
import '../../test/dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestServices } from '../../application/testing/test-services';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';
import { buildRoutes, type ScreenMap } from './routes';

function renderApp(screens: ScreenMap = defaultScreens, initialPath = '/') {
  const router = createMemoryRouter(buildRoutes(screens), { initialEntries: [initialPath] });
  render(
    <ServicesContext value={createTestServices()}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ServicesContext>,
  );
  return router;
}

const heading = () => screen.getByRole('heading', { level: 1 });
const tab = (name: string) => screen.getByRole('link', { name: new RegExp(`^${name}$`) });

describe('nawigacja', () => {
  it('startuje na Planie', () => {
    renderApp();
    expect(heading()).toHaveTextContent('Plan');
    expect(tab('Plan')).toHaveAttribute('aria-current', 'page');
  });

  it.each(['Spiżarnia', 'Przepisy', 'Zakupy', 'Więcej', 'Plan'])(
    'zakładka „%s” prowadzi do swojej sekcji',
    async (name) => {
      renderApp(defaultScreens, '/zakupy');
      await userEvent.click(tab(name));
      expect(heading()).toHaveTextContent(name);
      expect(tab(name)).toHaveAttribute('aria-current', 'page');
    },
  );

  it('nieznana ścieżka przekierowuje na Plan', () => {
    renderApp(defaultScreens, '/nie-ma-takiej');
    expect(heading()).toHaveTextContent('Plan');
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
    renderApp({ ...defaultScreens, recipes: Broken });

    await userEvent.click(tab('Przepisy'));
    expect(screen.getByRole('alert')).toHaveTextContent('Coś poszło nie tak');
    expect(screen.getByRole('navigation', { name: 'Główna nawigacja' })).toBeVisible();

    await userEvent.click(tab('Spiżarnia'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(heading()).toHaveTextContent('Spiżarnia');
  });

  it('przycisk „Wróć” wraca do poprzedniego ekranu', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderApp({ ...defaultScreens, recipes: Broken });

    await userEvent.click(tab('Zakupy'));
    await userEvent.click(tab('Przepisy'));
    await userEvent.click(screen.getByRole('button', { name: 'Wróć' }));

    expect(heading()).toHaveTextContent('Zakupy');
  });

  it('„Wróć” bez historii prowadzi na Plan', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderApp({ ...defaultScreens, recipes: Broken }, '/przepisy');

    await userEvent.click(screen.getByRole('button', { name: 'Wróć' }));
    expect(heading()).toHaveTextContent('Plan');
  });
});
