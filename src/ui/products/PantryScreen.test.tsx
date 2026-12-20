// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { aProduct } from '../../application/testing/fixtures';
import { createTestServices } from '../../application/testing/test-services';
import type { Product } from '../../domain/model';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';

const CATALOG: Product[] = [
  aProduct({ name: 'Skyr naturalny', category: 'dairy_eggs', packageLabel: 'kubek 450 g' }),
  aProduct({ name: 'Skyr pitny waniliowy', category: 'dairy_eggs' }),
  aProduct({ name: 'Twaróg półtłusty', category: 'dairy_eggs' }),
  aProduct({ name: 'Jajka L', category: 'dairy_eggs', baseUnit: 'szt', gramsPerPiece: 60 }),
  aProduct({
    name: 'Łosoś wędzony',
    category: 'meat_fish',
    kcal: 162,
    protein: 21.5,
    carbs: 0,
    fat: 8.4,
  }),
  aProduct({ name: 'Pierś z kurczaka', category: 'meat_fish' }),
  aProduct({ name: 'Mąka orkiszowa', category: 'dry_canned', archivedAt: 1 }),
];

async function renderPantry(products: Product[] = CATALOG, path = '/spizarnia') {
  const services = createTestServices();
  await services.products.saveMany(products);
  const router = createMemoryRouter(buildRoutes(defaultScreens), { initialEntries: [path] });
  render(
    <ServicesContext value={services}>
      <RouterProvider router={router} />
    </ServicesContext>,
  );
  return router;
}

const names = async () =>
  within(await screen.findByRole('list', { name: 'Produkty' }))
    .getAllByRole('listitem')
    .map((li) => li.querySelector('span')?.textContent);

describe('Spiżarnia – lista produktów (US-2.1)', () => {
  it('pokazuje aktywne produkty alfabetycznie, bez zarchiwizowanych', async () => {
    await renderPantry();
    expect(await names()).toEqual([
      'Jajka L',
      'Łosoś wędzony',
      'Pierś z kurczaka',
      'Skyr naturalny',
      'Skyr pitny waniliowy',
      'Twaróg półtłusty',
    ]);
    expect(screen.getByText('6 z 6')).toBeInTheDocument();
  });

  it('„skyr” pokazuje tylko produkty zawierające „skyr”, bez względu na wielkość liter', async () => {
    const user = userEvent.setup();
    await renderPantry();
    await user.type(await screen.findByRole('searchbox', { name: 'Szukaj produktu' }), 'SKYR');
    expect(await names()).toEqual(['Skyr naturalny', 'Skyr pitny waniliowy']);
  });

  it('wyszukiwanie ignoruje polskie znaki', async () => {
    const user = userEvent.setup();
    await renderPantry();
    await user.type(await screen.findByRole('searchbox'), 'losos');
    expect(await names()).toEqual(['Łosoś wędzony']);
  });

  it('filtr działu „Nabiał i jajka” pokazuje tylko ten dział, alfabetycznie', async () => {
    const user = userEvent.setup();
    await renderPantry();
    const chip = await screen.findByRole('button', { name: /^Nabiał i jajka/ });
    await user.click(chip);

    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(await names()).toEqual([
      'Jajka L',
      'Skyr naturalny',
      'Skyr pitny waniliowy',
      'Twaróg półtłusty',
    ]);
  });

  it('wyszukiwanie i filtr są w adresie i przetrwają powrót', async () => {
    const router = await renderPantry(CATALOG, '/spizarnia?q=skyr&dzial=dairy_eggs');
    expect(await names()).toEqual(['Skyr naturalny', 'Skyr pitny waniliowy']);
    expect(screen.getByRole('searchbox')).toHaveValue('skyr');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Wyczyść wyszukiwanie' }));
    expect(router.state.location.search).toBe('?dzial=dairy_eggs');
  });

  it('brak wyników wyszukiwania', async () => {
    const user = userEvent.setup();
    await renderPantry();
    await user.type(await screen.findByRole('searchbox'), 'ananas');
    expect(screen.getByText('Brak produktów pasujących do wyszukiwania.')).toBeInTheDocument();
  });

  it('pusty katalog prowadzi do importu', async () => {
    await renderPantry([]);
    expect(await screen.findByRole('link', { name: 'Import z arkusza' })).toHaveAttribute(
      'href',
      '/wiecej/import',
    );
  });

  it('pokazuje makro na 100 g, opakowanie i wagę sztuki', async () => {
    await renderPantry();
    const list = await screen.findByRole('list', { name: 'Produkty' });
    expect(within(list).getByText(/162 kcal · B 21,5 · W 0 · T 8,4/)).toBeInTheDocument();
    expect(within(list).getByText('kubek 450 g')).toBeInTheDocument();
    expect(within(list).getByText(/1 szt\. = 60 g/)).toBeInTheDocument();
  });
});
