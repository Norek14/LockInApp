// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { aProduct, aRecipe, anIngredient } from '../../application/testing/fixtures';
import { createTestServices } from '../../application/testing/test-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

async function renderApp(path: string) {
  const services = createTestServices();
  await services.products.saveMany([
    aProduct({
      id: 'kurczak',
      name: 'Pierś z kurczaka',
      kcal: 110,
      protein: 23,
      carbs: 0,
      fat: 1.5,
    }),
    aProduct({ id: 'ryz', name: 'Ryż basmati', kcal: 350, protein: 7, carbs: 78, fat: 1 }),
    aProduct({
      id: 'stary',
      name: 'Stary ser',
      kcal: 300,
      protein: 25,
      carbs: 0,
      fat: 22,
      archivedAt: 1,
    }),
  ]);
  await services.recipes.save(
    aRecipe({
      id: 'butter',
      slug: 'butter',
      name: 'Butter chicken',
      category: 'lunch',
      fridgeDays: 3,
    }),
  );
  await services.recipes.replaceIngredients('butter', [
    anIngredient({ recipeId: 'butter', productId: 'kurczak', quantity: 200 }),
    anIngredient({ recipeId: 'butter', productId: 'stary', quantity: 20 }),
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

const form = () => screen.getByRole('form', { name: 'Przepis' });
const macros = () => screen.getByLabelText('Makro na porcję');
const rows = () =>
  within(screen.getByRole('list', { name: 'Składniki przepisu' })).getAllByRole('listitem');

async function pickProduct(user: ReturnType<typeof userEvent.setup>, query: string, name: RegExp) {
  await user.click(await screen.findByRole('button', { name: 'Dodaj składnik' }));
  const picker = screen.getByRole('dialog', { name: 'Dodaj składnik' });
  await user.type(within(picker).getByRole('searchbox', { name: 'Szukaj produktu' }), query);
  await user.click(within(picker).getByRole('button', { name }));
}

describe('RecipeFormScreen', () => {
  it('tworzy przepis z produktem z katalogu, makro aktualizuje się na żywo', async () => {
    const { services, router, user } = await renderApp('/przepisy?posilek=lunch');
    await user.click(await screen.findByRole('link', { name: 'Dodaj przepis' }));
    expect(await screen.findByRole('heading', { name: 'Nowy przepis' })).toBeInTheDocument();

    await user.type(within(form()).getByLabelText('Nazwa'), 'Kurczak z ryżem');
    await user.selectOptions(within(form()).getByLabelText('Posiłek'), 'Obiad');
    await user.type(within(form()).getByLabelText('Czas (min)'), '25');
    expect(macros()).toHaveTextContent('0 kcal');

    await pickProduct(user, 'kurcz', /Pierś z kurczaka/);
    const quantity = within(rows()[0] ?? form()).getByLabelText('Pierś z kurczaka');
    expect(quantity).toHaveFocus();
    await user.type(quantity, '200');
    expect(macros()).toHaveTextContent('220 kcal · B 46 g · W 0 g · T 3 g');

    await pickProduct(user, 'ryz', /Ryż basmati/);
    await user.type(screen.getByLabelText('Ryż basmati'), '80');
    expect(macros()).toHaveTextContent('500 kcal · B 51,6 g');

    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByText('Dodano przepis')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Kurczak z ryżem' })).toBeInTheDocument();
    const saved = await services.recipes.getBySlug('kurczak-z-ryzem');
    expect(saved).toMatchObject({ category: 'lunch', prepMinutes: 25 });

    // Szczegóły wracają do listy z filtrem, z której zaczęliśmy.
    await user.click(screen.getByRole('link', { name: 'Wróć' }));
    await screen.findByRole('list', { name: 'Przepisy' });
    expect(router.state.location.search).toBe('?posilek=lunch');
  });

  it('nie dodaje tego samego produktu drugi raz — wskazuje istniejący wiersz', async () => {
    const { user } = await renderApp('/przepisy/nowy');
    await screen.findByRole('heading', { name: 'Nowy przepis' });
    await pickProduct(user, 'kurcz', /Pierś z kurczaka/);
    await user.type(screen.getByLabelText('Pierś z kurczaka'), '150');

    await user.click(await screen.findByRole('button', { name: 'Dodaj składnik' }));
    const picker = screen.getByRole('dialog', { name: 'Dodaj składnik' });
    expect(within(picker).getByRole('button', { name: /Pierś z kurczaka/ })).toHaveTextContent(
      'W przepisie',
    );
    await user.click(within(picker).getByRole('button', { name: /Pierś z kurczaka/ }));

    expect(
      await screen.findByText('Pierś z kurczaka jest już w przepisie — zmień ilość w jego wierszu'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(rows()).toHaveLength(1);
    // Fokus trafia do istniejącego wiersza po zamknięciu pickera.
    await waitFor(() => {
      expect(screen.getByLabelText('Pierś z kurczaka')).toHaveFocus();
    });
  });

  it('blokuje zapis przepisu bez składników', async () => {
    const { services, user } = await renderApp('/przepisy/nowy');
    await user.type(await screen.findByLabelText('Nazwa'), 'Pusty');
    await user.selectOptions(screen.getByLabelText('Posiłek'), 'Obiad');
    await user.type(screen.getByLabelText('Czas (min)'), '5');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Dodaj co najmniej jeden składnik');
    expect(await services.recipes.getBySlug('pusty')).toBeUndefined();
  });

  it('dodaje nowy produkt z pickera bez wychodzenia z formularza', async () => {
    const { services, user } = await renderApp('/przepisy/nowy');
    await screen.findByRole('heading', { name: 'Nowy przepis' });
    await user.click(await screen.findByRole('button', { name: 'Dodaj składnik' }));
    const picker = screen.getByRole('dialog', { name: 'Dodaj składnik' });
    await user.type(within(picker).getByRole('searchbox'), 'Tofu naturalne');
    expect(
      within(picker).getByText('Brak produktów pasujących do wyszukiwania.'),
    ).toBeInTheDocument();
    await user.click(within(picker).getByRole('button', { name: 'Dodaj nowy produkt' }));

    const productForm = within(screen.getByRole('dialog', { name: 'Nowy produkt' }));
    expect(productForm.getByLabelText('Nazwa')).toHaveValue('Tofu naturalne');
    await user.selectOptions(productForm.getByLabelText('Dział'), 'Nabiał i jajka');
    for (const [label, value] of [
      ['Kalorie (kcal)', '120'],
      ['Białko (g)', '12'],
      ['Węglowodany (g)', '2'],
      ['Tłuszcz (g)', '7'],
      ['Opakowanie (g)', '180'],
    ] as const) {
      await user.type(productForm.getByLabelText(label), value);
    }
    await user.click(productForm.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Dodano produkt „Tofu naturalne”')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent('Tofu naturalne');
    expect(await services.products.getBySlug('tofu-naturalne')).toBeDefined();
  });

  it('edytuje przepis ze szczegółów, zachowując zarchiwizowany składnik', async () => {
    const { services, user } = await renderApp('/przepisy/butter');
    await user.click(await screen.findByRole('link', { name: 'Edytuj przepis' }));
    expect(await screen.findByRole('heading', { name: 'Edycja przepisu' })).toBeInTheDocument();

    expect(screen.getByLabelText('Nazwa')).toHaveValue('Butter chicken');
    expect(screen.getByLabelText('Dni w lodówce')).toHaveValue('3');
    expect(rows().map((row) => row.textContent)).toEqual(['Pierś z kurczakag', 'Stary serg']);
    expect(screen.getByLabelText('Pierś z kurczaka')).toHaveValue('200');

    await user.clear(screen.getByLabelText('Pierś z kurczaka'));
    await user.type(screen.getByLabelText('Pierś z kurczaka'), '250');
    await user.click(screen.getByRole('button', { name: 'Usuń Stary ser' }));
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Zapisano zmiany')).toBeInTheDocument();
    const ingredients = within(await screen.findByRole('list', { name: 'Składniki' }));
    expect(ingredients.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      'Pierś z kurczaka250 g',
    ]);
    expect((await services.recipes.getById('butter'))?.slug).toBe('butter');
  });
});
