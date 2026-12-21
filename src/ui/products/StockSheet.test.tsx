// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { adjustStock } from '../../application/pantry/adjust-stock';
import { aProduct } from '../../application/testing/fixtures';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

async function renderPantry() {
  const services = createDexieTestServices();
  await services.products.saveMany([
    aProduct({
      id: 'jajka',
      name: 'Jajka L',
      category: 'dairy_eggs',
      baseUnit: 'szt',
      packageSize: 10,
    }),
    aProduct({
      id: 'ryz',
      name: 'Ryż basmati',
      category: 'dry_canned',
      packageSize: 1000,
      packageLabel: 'paczka 1 kg',
    }),
    aProduct({ id: 'sol', name: 'Sól', category: 'sauces_spices', isStaple: true }),
  ]);
  await adjustStock(services, { productId: 'jajka', quantity: '6' });
  const router = createMemoryRouter(buildRoutes(defaultScreens), {
    initialEntries: ['/spizarnia'],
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

const sheet = () => screen.getByRole('dialog');
const input = () => within(sheet()).getByLabelText('Stan (szt.)');

describe('Korekta stanu (US-4.2)', () => {
  it('Jajka 6 szt. → 10 szt.: stan 10 i ruch ADJUST +4', async () => {
    const { services, user } = await renderPantry();

    await user.click(await screen.findByRole('button', { name: 'Zmień stan: Jajka L' }));
    expect(sheet()).toHaveAccessibleName('Jajka L');
    expect(sheet()).toHaveAccessibleDescription('Teraz: 6 szt.');
    expect(input()).toHaveValue('6');

    await user.clear(input());
    await user.type(input(), '10');
    await user.click(within(sheet()).getByRole('button', { name: 'Zapisz stan' }));

    expect(await screen.findByText('Jajka L: 10 szt.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Zmień stan: Jajka L' })).toHaveTextContent(
      '10 szt.',
    );
    expect(
      (await services.stockMovements.listByProduct('jajka')).map((m) => [m.reason, m.delta]),
    ).toEqual([
      ['ADJUST', 6],
      ['ADJUST', 4],
    ]);
  });

  it('„+1 opak.” dodaje wielkość opakowania produktu na gramy', async () => {
    const { services, user } = await renderPantry();
    await user.click(await screen.findByRole('button', { name: /^Pokaż puste/ }));
    await user.click(screen.getByRole('button', { name: 'Zmień stan: Ryż basmati' }));

    const field = within(sheet()).getByLabelText('Stan (g)');
    expect(field).toHaveValue('0');
    expect(within(sheet()).getByRole('button', { name: /^Odejmij opakowanie/ })).toBeDisabled();
    await user.click(within(sheet()).getByRole('button', { name: 'Dodaj opakowanie (1 kg)' }));
    await user.click(within(sheet()).getByRole('button', { name: 'Dodaj opakowanie (1 kg)' }));
    expect(field).toHaveValue('2000');
    expect(field).toHaveAccessibleDescription('= 2 kg');
    await user.click(within(sheet()).getByRole('button', { name: 'Odejmij opakowanie (1 kg)' }));
    await user.click(within(sheet()).getByRole('button', { name: 'Zapisz stan' }));

    expect(await screen.findByText('Ryż basmati: 1 kg')).toBeInTheDocument();
    expect(await services.pantryStock.get('ryz')).toMatchObject({ quantity: 1000 });
  });

  it('błędna ilość zostaje w panelu z komunikatem; Escape zamyka bez zapisu', async () => {
    const { services, user } = await renderPantry();
    await user.click(await screen.findByRole('button', { name: 'Zmień stan: Jajka L' }));
    await user.clear(input());
    await user.type(input(), '2,5');
    await user.click(within(sheet()).getByRole('button', { name: 'Zapisz stan' }));

    expect(input()).toHaveAccessibleDescription('Wpisz liczbę całkowitą');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await services.stockMovements.listByProduct('jajka')).toHaveLength(1);
  });

  it('produkt „zawsze w domu” nie ma korekty ilości', async () => {
    await renderPantry();
    await screen.findByRole('region', { name: 'Produkty' });
    expect(screen.queryByRole('button', { name: 'Zmień stan: Sól' })).not.toBeInTheDocument();
  });
});

describe('„Kończy się” (US-4.3)', () => {
  it('przełącza flagę produktu „zawsze w domu” jednym stuknięciem', async () => {
    const { services, user } = await renderPantry();
    const toggle = await screen.findByRole('button', { name: 'Kończy się: Sól' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveTextContent('zawsze w domu');

    await user.click(toggle);
    expect(await screen.findByText('Sól: kończy się')).toBeInTheDocument();
    await waitFor(() => {
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
    });
    expect(toggle).toHaveTextContent('Kończy się');
    expect(await services.pantryStock.get('sol')).toMatchObject({ lowFlag: true });

    await user.click(toggle);
    await waitFor(() => {
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
    });
    expect(await services.stockMovements.listByProduct('sol')).toEqual([]);
  });
});
