// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { adjustStock } from '../../application/pantry/adjust-stock';
import { aProduct, aRecipe, anIngredient } from '../../application/testing/fixtures';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

async function renderApp(path: string) {
  const services = createDexieTestServices();
  await services.products.saveMany([
    aProduct({ id: 'jajka', name: 'Jajka L', baseUnit: 'szt' }),
    aProduct({ id: 'szynka', name: 'Szynka' }),
  ]);
  await services.recipes.save(aRecipe({ id: 'omlet', name: 'Omlet z szynką' }));
  await services.recipes.replaceIngredients('omlet', [
    anIngredient({ recipeId: 'omlet', productId: 'jajka', quantity: 3 }),
    anIngredient({ recipeId: 'omlet', productId: 'szynka', quantity: 50 }),
  ]);
  await adjustStock(services, { productId: 'jajka', quantity: '10' });
  await adjustStock(services, { productId: 'szynka', quantity: '200' });
  const router = createMemoryRouter(buildRoutes(defaultScreens), { initialEntries: [path] });
  render(
    <ServicesContext value={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ServicesContext>,
  );
  return { services, user: userEvent.setup() };
}

const sheet = () => screen.getByRole('dialog', { name: 'Zjadłem: Omlet z szynką' });

describe('„Zjadłem” spoza planu (US-5.2)', () => {
  it('z karty na liście: 1 porcja domyślnie, składniki schodzą ze stanu', async () => {
    const { services, user } = await renderApp('/przepisy');

    await user.click(await screen.findByRole('button', { name: 'Zjadłem: Omlet z szynką' }));
    expect(sheet()).toHaveAccessibleDescription('Spoza planu — plan tygodnia się nie zmieni');
    expect(within(sheet()).getByRole('group', { name: 'Zjedzone porcje' })).toHaveTextContent(
      '1 porcja',
    );
    expect(await within(sheet()).findByRole('listitem', { name: 'Jajka L' })).toHaveTextContent(
      '−3 szt.',
    );
    await user.click(within(sheet()).getByRole('button', { name: 'Zjadłem 1 porcję' }));

    expect(await screen.findByText('Omlet z szynką: zjedzono 1 porcję')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await services.pantryStock.get('jajka')).toMatchObject({ quantity: 7 });
    const [last] = (await services.stockMovements.listByProduct('szynka')).slice(-1);
    expect(last).toMatchObject({ delta: -50, reason: 'EAT', refId: 'omlet' });
  });

  it('ze szczegółów przepisu, 2 porcje', async () => {
    const { services, user } = await renderApp('/przepisy/omlet');
    await user.click(await screen.findByRole('button', { name: 'Zjadłem' }));
    await user.click(within(sheet()).getByRole('button', { name: 'Więcej zjedzonych porcji' }));
    expect(await within(sheet()).findByRole('listitem', { name: 'Szynka' })).toHaveTextContent(
      '−100 g',
    );
    await user.click(within(sheet()).getByRole('button', { name: 'Zjadłem 2 porcje' }));

    expect(await screen.findByText('Omlet z szynką: zjedzono 2 porcje')).toBeInTheDocument();
    expect(await services.pantryStock.get('szynka')).toMatchObject({ quantity: 100 });
  });
});
