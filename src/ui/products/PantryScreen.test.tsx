// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { aProduct } from '../../application/testing/fixtures';
import { createTestServices } from '../../application/testing/test-services';
import type { PantryStock, Product } from '../../domain/model';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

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

async function renderPantry(
  products: Product[] = CATALOG,
  path = '/spizarnia?puste=1',
  stock: PantryStock[] = [],
) {
  const services = createTestServices();
  await services.products.saveMany(products);
  for (const entry of stock) await services.pantryStock.save(entry);
  const router = createMemoryRouter(buildRoutes(defaultScreens), { initialEntries: [path] });
  render(
    <ServicesContext value={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ServicesContext>,
  );
  return router;
}

const names = async () =>
  within(await screen.findByRole('region', { name: 'Produkty' }))
    .getAllByRole('listitem')
    .map((li) => li.querySelector('span')?.textContent);

describe('Spiżarnia – lista produktów (US-2.1)', () => {
  it('pokazuje aktywne produkty działami (alejki), w dziale alfabetycznie, bez zarchiwizowanych', async () => {
    await renderPantry();
    expect(await names()).toEqual([
      'Jajka L',
      'Skyr naturalny',
      'Skyr pitny waniliowy',
      'Twaróg półtłusty',
      'Łosoś wędzony',
      'Pierś z kurczaka',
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
    const list = await screen.findByRole('region', { name: 'Produkty' });
    expect(within(list).getByText(/162 kcal · B 21,5 · W 0 · T 8,4/)).toBeInTheDocument();
    expect(within(list).getByText('kubek 450 g')).toBeInTheDocument();
    expect(within(list).getByText(/1 szt\. = 60 g/)).toBeInTheDocument();
  });
});

const stockOf = (productId: string, quantity: number, lowFlag = false): PantryStock => ({
  productId,
  quantity,
  lowFlag,
  updatedAt: 0,
});

describe('Spiżarnia – stan (US-4.1)', () => {
  const PRODUCTS: Product[] = [
    aProduct({ id: 'jajka', name: 'Jajka L', category: 'dairy_eggs', baseUnit: 'szt' }),
    aProduct({ id: 'skyr', name: 'Skyr naturalny', category: 'dairy_eggs' }),
    aProduct({ id: 'kurczak', name: 'Pierś z kurczaka', category: 'meat_fish' }),
    aProduct({ id: 'mleko', name: 'Mleko 2%', category: 'dairy_eggs', baseUnit: 'ml' }),
    aProduct({ id: 'oliwa', name: 'Oliwa', category: 'sauces_spices', isStaple: true }),
    aProduct({ id: 'sol', name: 'Sól', category: 'sauces_spices', isStaple: true }),
  ];
  const STOCK = [
    stockOf('jajka', 6),
    stockOf('kurczak', 1200),
    stockOf('mleko', 750),
    stockOf('oliwa', 0, true),
  ];
  const row = (name: string) =>
    within(screen.getByRole('region', { name: 'Produkty' }))
      .getByText(name)
      .closest('li') as HTMLElement;

  it('grupuje według działów z ilością w czytelnej jednostce, puste ukryte', async () => {
    await renderPantry(PRODUCTS, '/spizarnia', STOCK);

    const region = await screen.findByRole('region', { name: 'Produkty' });
    const sections = within(region).getAllByRole('list');
    expect(sections.map((ul) => ul.getAttribute('aria-label'))).toEqual([
      'Nabiał i jajka',
      'Mięso i ryby',
      'Sosy i przyprawy',
    ]);
    expect(row('Jajka L')).toHaveTextContent('6 szt.');
    expect(row('Pierś z kurczaka')).toHaveTextContent('1,2 kg');
    expect(row('Mleko 2%')).toHaveTextContent('750 ml');
    expect(row('Sól')).toHaveTextContent('zawsze w domu');
    expect(within(region).queryByText('Skyr naturalny')).not.toBeInTheDocument();
    expect(screen.getByText('5 z 6')).toBeInTheDocument();
  });

  it('„Kończy się” przy produkcie „zawsze w domu” z flagą', async () => {
    await renderPantry(PRODUCTS, '/spizarnia', STOCK);
    await screen.findByRole('region', { name: 'Produkty' });
    expect(within(row('Oliwa')).getByText('Kończy się')).toBeInTheDocument();
    expect(within(row('Sól')).queryByText('Kończy się')).not.toBeInTheDocument();
  });

  it('„Pokaż puste” odsłania produkty bez stanu i trzyma wybór w adresie', async () => {
    const user = userEvent.setup();
    const router = await renderPantry(PRODUCTS, '/spizarnia', STOCK);
    const toggle = await screen.findByRole('button', { name: /^Pokaż puste/ });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveTextContent('1');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(router.state.location.search).toBe('?puste=1');
    expect(row('Skyr naturalny')).toHaveTextContent('brak');
  });

  it('wyszukiwarka znajduje też puste produkty', async () => {
    const user = userEvent.setup();
    await renderPantry(PRODUCTS, '/spizarnia', STOCK);
    await user.type(await screen.findByRole('searchbox'), 'skyr');
    expect(await names()).toEqual(['Skyr naturalny']);
    expect(screen.queryByRole('button', { name: /^Pokaż puste/ })).not.toBeInTheDocument();
  });

  it('sam katalog bez stanu: pusta spiżarnia z przełącznikiem', async () => {
    await renderPantry(PRODUCTS.slice(0, 2), '/spizarnia');
    expect(await screen.findByText('Spiżarnia jest pusta')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Pokaż puste/ })).toHaveTextContent('2');
  });
});
