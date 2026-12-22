// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { eatRecipe } from '../../application/cooking/eat-recipe';
import { adjustStock } from '../../application/pantry/adjust-stock';
import { aMovement, anIngredient, aProduct, aRecipe } from '../../application/testing/fixtures';
import { createTestServices } from '../../application/testing/test-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

async function renderApp(path: string) {
  let now = Date.parse('2026-12-24T12:00:00+01:00');
  const services = createTestServices({ clock: { now: () => (now += 60_000) } });
  await services.products.saveMany([
    aProduct({ id: 'jajka', name: 'Jajka L', category: 'dairy_eggs', baseUnit: 'szt' }),
    aProduct({ id: 'ryz', name: 'Ryż basmati' }),
  ]);
  await services.recipes.saveMany([aRecipe({ id: 'jajecznica', name: 'Jajecznica' })]);
  await services.recipes.replaceIngredients('jajecznica', [
    anIngredient({ recipeId: 'jajecznica', productId: 'jajka', quantity: 4 }),
  ]);
  await adjustStock(services, { productId: 'jajka', quantity: '10' });
  await eatRecipe(services, { recipeId: 'jajecznica', portions: 1 });
  await services.stockMovements.append(
    Array.from({ length: 35 }, (_, i) =>
      aMovement({ productId: 'ryz', delta: i + 1, createdAt: i + 1, batchId: `b${String(i)}` }),
    ),
  );
  const router = createMemoryRouter(buildRoutes(defaultScreens), { initialEntries: [path] });
  render(
    <ServicesContext value={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ServicesContext>,
  );
  return { router, user: userEvent.setup() };
}

const rows = async () =>
  within(await screen.findByRole('list', { name: 'Ruchy produktu' })).getAllByRole('listitem');

describe('Historia ruchów produktu (US-4.5)', () => {
  it('z panelu stanu: ruchy od najnowszego; „Wróć” zachowuje filtr listy', async () => {
    const { router, user } = await renderApp('/spizarnia?dzial=dairy_eggs');
    await user.click(await screen.findByRole('button', { name: 'Zmień stan: Jajka L' }));
    await user.click(screen.getByRole('link', { name: 'Historia ruchów' }));

    const [newest, oldest] = await rows();
    expect(newest).toHaveTextContent('Zjedzenie');
    expect(newest).toHaveTextContent('Jajecznica');
    expect(newest).toHaveTextContent('24 grudnia 2026');
    expect(newest).toHaveTextContent('−4 szt.');
    expect(newest).toHaveTextContent('stan: 6 szt.');
    expect(oldest).toHaveTextContent('Korekta stanu');
    expect(oldest).toHaveTextContent('+10 szt.');

    await user.click(screen.getByRole('link', { name: 'Wróć' }));
    expect(router.state.location.pathname + router.state.location.search).toBe(
      '/spizarnia?dzial=dairy_eggs',
    );
  });

  it('z edycji produktu: 30 ruchów na stronę, „Wróć” prowadzi do edycji', async () => {
    const { router, user } = await renderApp('/spizarnia/produkt/ryz');
    await user.click(await screen.findByRole('link', { name: 'Historia ruchów' }));

    expect(await rows()).toHaveLength(30);
    await user.click(screen.getByRole('button', { name: 'Pokaż starsze (5)' }));
    expect(await rows()).toHaveLength(35);
    expect(screen.queryByRole('button', { name: /Pokaż starsze/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Wróć' }));
    expect(router.state.location.pathname).toBe('/spizarnia/produkt/ryz');
  });
});
