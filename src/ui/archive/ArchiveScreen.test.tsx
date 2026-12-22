// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { anIngredient, aProduct, aRecipe } from '../../application/testing/fixtures';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

async function renderApp(path: string) {
  const services = createDexieTestServices();
  await services.products.saveMany([
    aProduct({ id: 'kurczak', name: 'Pierś z kurczaka', category: 'meat_fish' }),
    aProduct({ id: 'tofu', name: 'Tofu', category: 'meat_fish' }),
  ]);
  await services.recipes.save(aRecipe({ id: 'butter', name: 'Butter chicken' }));
  await services.recipes.replaceIngredients('butter', [
    anIngredient({ recipeId: 'butter', productId: 'kurczak' }),
  ]);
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

describe('Archiwizacja produktu (US-2.3)', () => {
  it('produkt w aktywnym przepisie: lista przepisów i zablokowany przycisk', async () => {
    await renderApp('/spizarnia/produkt/kurczak');

    expect(await screen.findByText(/Używany w przepisach: Butter chicken\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Archiwizuj produkt' })).toBeDisabled();
  });

  it('nieużywany: archiwizacja chowa go ze spiżarni, Archiwum pozwala przywrócić', async () => {
    const { services, router, user } = await renderApp('/spizarnia/produkt/tofu');

    const button = await screen.findByRole('button', { name: 'Archiwizuj produkt' });
    await waitFor(() => {
      expect(button).toBeEnabled();
    });
    await user.click(button);

    expect(await screen.findByText('Zarchiwizowano: Tofu')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/spizarnia');
    expect((await services.products.list()).map((p) => p.name)).toEqual(['Pierś z kurczaka']);

    await user.click(screen.getByRole('link', { name: 'Więcej' }));
    await user.click(await screen.findByRole('link', { name: /Archiwum/ }));
    const list = await screen.findByRole('list', { name: 'Produkty' });
    expect(within(list).getByRole('listitem')).toHaveTextContent('Tofu');
    await user.click(within(list).getByRole('button', { name: 'Przywróć: Tofu' }));

    expect(await screen.findByText('Przywrócono: Tofu')).toBeInTheDocument();
    expect(await screen.findByText('Brak zarchiwizowanych produktów')).toBeInTheDocument();
  });
});
