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
import { ToastProvider } from '../toast/ToastProvider';

async function renderApp(products: Product[] = [], path = '/spizarnia?puste=1') {
  const services = createTestServices();
  await services.products.saveMany(products);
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

const form = () => screen.getByRole('form', { name: 'Produkt' });
const field = (label: string) => within(form()).getByLabelText(label);

describe('ProductFormScreen', () => {
  it('dodaje produkt z formularza i wraca do listy z zachowanym filtrem', async () => {
    const { services, router, user } = await renderApp(
      [aProduct({ name: 'Twaróg', category: 'dairy_eggs' })],
      '/spizarnia?dzial=dairy_eggs&puste=1',
    );

    await user.click(await screen.findByRole('link', { name: 'Dodaj produkt' }));
    expect(await screen.findByRole('heading', { name: 'Nowy produkt' })).toBeInTheDocument();
    // Dział podpowiedziany z filtra listy.
    expect(field('Dział')).toHaveValue('dairy_eggs');

    await user.type(field('Nazwa'), 'Skyr naturalny');
    await user.type(field('Kalorie (kcal)'), '63');
    await user.type(field('Białko (g)'), '11');
    await user.type(field('Węglowodany (g)'), '4');
    await user.type(field('Tłuszcz (g)'), '0,2');
    await user.type(field('Opakowanie (g)'), '450');
    await user.type(field('Opis opakowania'), 'kubek 450 g');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Dodano produkt')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/spizarnia');
    expect(router.state.location.search).toBe('?dzial=dairy_eggs&puste=1');
    const list = await screen.findByRole('region', { name: 'Produkty' });
    expect(within(list).getByText('Skyr naturalny')).toBeInTheDocument();
    expect(await services.products.getBySlug('skyr-naturalny')).toMatchObject({
      fat: 0.2,
      packageSize: 450,
      packageLabel: 'kubek 450 g',
    });
  });

  it('blokuje zapis produktu na sztuki bez wagi sztuki', async () => {
    const { services, user } = await renderApp([], '/spizarnia/produkt/nowy');

    await user.type(await screen.findByLabelText('Nazwa'), 'Jajka L');
    await user.selectOptions(field('Dział'), 'Nabiał i jajka');
    await user.click(within(form()).getByRole('radio', { name: 'szt.' }));
    for (const [label, value] of [
      ['Kalorie (kcal)', '140'],
      ['Białko (g)', '12,6'],
      ['Węglowodany (g)', '0,8'],
      ['Tłuszcz (g)', '9,9'],
      ['Opakowanie (szt.)', '10'],
    ] as const) {
      await user.type(field(label), value);
    }
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    const weight = field('Waga 1 szt. (g)');
    expect(weight).toHaveAccessibleDescription('Podaj wagę 1 szt. w gramach');
    expect(weight).toHaveAttribute('aria-invalid', 'true');
    expect(await services.products.list()).toEqual([]);

    await user.type(weight, '60');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByText('Dodano produkt')).toBeInTheDocument();
    expect(await services.products.getBySlug('jajka-l')).toMatchObject({ gramsPerPiece: 60 });
  });

  it('pokazuje błędy pól i nie zapisuje pustego formularza', async () => {
    const { services, user } = await renderApp([], '/spizarnia/produkt/nowy');
    await user.click(await screen.findByRole('button', { name: 'Zapisz' }));

    expect(field('Nazwa')).toHaveAccessibleDescription('Podaj nazwę');
    expect(field('Dział')).toHaveAccessibleDescription('Wybierz dział');
    expect(field('Kalorie (kcal)')).toHaveAccessibleDescription('Wymagane');
    expect(await services.products.list()).toEqual([]);
  });

  it('ostrzega miękko, gdy kcal odbiegają od makro o ponad 15%, ale pozwala zapisać', async () => {
    const { services, user } = await renderApp([], '/spizarnia/produkt/nowy');
    await user.type(await screen.findByLabelText('Nazwa'), 'Sos zero');
    await user.selectOptions(field('Dział'), 'Sosy i przyprawy');
    await user.type(field('Kalorie (kcal)'), '10');
    await user.type(field('Białko (g)'), '0');
    await user.type(field('Węglowodany (g)'), '1');
    expect(screen.queryByText(/Kalorie nie zgadzają się/)).not.toBeInTheDocument();
    await user.type(field('Tłuszcz (g)'), '0');

    expect(screen.getByRole('status')).toHaveTextContent('wychodzi ~4 kcal');

    await user.clear(field('Kalorie (kcal)'));
    await user.type(field('Kalorie (kcal)'), '4,5');
    expect(screen.queryByText(/Kalorie nie zgadzają się/)).not.toBeInTheDocument();

    await user.clear(field('Kalorie (kcal)'));
    await user.type(field('Kalorie (kcal)'), '10');
    await user.type(field('Opakowanie (g)'), '300');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByText('Dodano produkt')).toBeInTheDocument();
    expect(await services.products.getBySlug('sos-zero')).toMatchObject({ kcal: 10 });
  });

  it('edytuje produkt kliknięty na liście, zachowując slug', async () => {
    const { services, router, user } = await renderApp([
      aProduct({
        id: 'p-1',
        slug: 'piers-z-kurczaka',
        name: 'Pierś z kurczaka',
        category: 'meat_fish',
        kcal: 110,
        protein: 23,
        carbs: 0,
        fat: 1.5,
      }),
    ]);

    await user.click(await screen.findByRole('link', { name: /Pierś z kurczaka/ }));
    expect(await screen.findByRole('heading', { name: 'Edycja produktu' })).toBeInTheDocument();
    expect(field('Tłuszcz (g)')).toHaveValue('1,5');

    await user.clear(field('Nazwa'));
    await user.type(field('Nazwa'), 'Filet z kurczaka');
    await user.clear(field('Kalorie (kcal)'));
    await user.type(field('Kalorie (kcal)'), '123');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Zapisano zmiany')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/spizarnia');
    expect(await services.products.getById('p-1')).toMatchObject({
      slug: 'piers-z-kurczaka',
      name: 'Filet z kurczaka',
      kcal: 123,
    });
  });

  it('informuje o nieistniejącym produkcie', async () => {
    await renderApp([], '/spizarnia/produkt/brak');
    expect(await screen.findByText('Nie znaleziono produktu.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wróć do listy' })).toHaveAttribute(
      'href',
      '/spizarnia',
    );
  });
});
