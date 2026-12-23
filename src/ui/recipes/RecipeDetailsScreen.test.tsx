// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { aProduct, aRecipe, anIngredient } from '../../application/testing/fixtures';
import { createTestServices } from '../../application/testing/test-services';
import type { AppServices } from '../../application/services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

const BUTTER = aRecipe({
  id: 'butter',
  name: 'Butter chicken',
  category: 'lunch',
  prepMinutes: 40,
  fridgeDays: 3,
  freezable: true,
  equipment: ['Patelnia', 'Garnek'],
  instructions: '1. Pokrój kurczaka.\n2. Duś w sosie 20 min.',
});

async function renderDetails(path = '/przepisy/butter', overrides: Partial<AppServices> = {}) {
  const services = createTestServices(overrides);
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
      id: 'tortilla',
      name: 'Tortilla',
      baseUnit: 'szt',
      gramsPerPiece: 62,
      kcal: 300,
      protein: 8,
      carbs: 50,
      fat: 7,
      archivedAt: 1,
    }),
  ]);
  await services.recipes.saveMany([BUTTER]);
  await services.recipes.replaceIngredients('butter', [
    anIngredient({ recipeId: 'butter', productId: 'kurczak', quantity: 200 }),
    anIngredient({ recipeId: 'butter', productId: 'ryz', quantity: 80 }),
    anIngredient({ recipeId: 'butter', productId: 'tortilla', quantity: 1 }),
  ]);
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

const ingredientRows = () =>
  within(screen.getByRole('list', { name: 'Składniki' })).getAllByRole('listitem');
const macroCard = () => screen.getByRole('region', { name: 'Makro na porcję' });

describe('RecipeDetailsScreen', () => {
  it('pokazuje makro porcji, składniki, sprzęt, instrukcję i dni w lodówce', async () => {
    await renderDetails();
    expect(await screen.findByRole('heading', { name: 'Butter chicken' })).toBeInTheDocument();
    // 200 g kurczaka (220 kcal) + 80 g ryżu (280) + 1 tortilla 62 g (186) = 686 kcal
    expect(within(macroCard()).getByText('686')).toBeInTheDocument();
    expect(macroCard()).toHaveTextContent('białko56,6 g');
    expect(ingredientRows().map((row) => row.textContent)).toEqual([
      'Pierś z kurczaka200 g',
      'Ryż basmati80 g',
      'Tortilla1 szt.ok. 62 g',
    ]);
    expect(screen.getByText('3 dni w lodówce')).toBeInTheDocument();
    expect(screen.getByText('Do mrożenia')).toBeInTheDocument();
    expect(screen.getByText('Garnek')).toBeInTheDocument();
    expect(screen.getByText(/2\. Duś w sosie 20 min\./)).toBeInTheDocument();
  });

  it('4 porcje: składniki × 4, makro porcji bez zmian, suma kcal × 4', async () => {
    const { router, user } = await renderDetails();
    const more = await screen.findByRole('button', { name: 'Więcej porcji' });
    for (let i = 0; i < 3; i++) await user.click(more);

    expect(screen.getByRole('group', { name: 'Liczba porcji' })).toHaveTextContent('4 porcje');
    expect(ingredientRows()[0]).toHaveTextContent('Pierś z kurczaka800 g');
    expect(ingredientRows()[2]).toHaveTextContent('4 szt.ok. 248 g');
    expect(within(macroCard()).getByText('686')).toBeInTheDocument();
    expect(macroCard()).toHaveTextContent('Razem (4 porcje): 2744 kcal · 226,2 g białka');
    expect(router.state.location.search).toBe('?porcje=4');
  });

  it('odczytuje porcje z adresu i nie schodzi poniżej 1', async () => {
    const { user } = await renderDetails('/przepisy/butter?porcje=2');
    const fewer = await screen.findByRole('button', { name: 'Mniej porcji' });
    expect(ingredientRows()[1]).toHaveTextContent('160 g');

    await user.click(fewer);
    expect(screen.getByRole('group', { name: 'Liczba porcji' })).toHaveTextContent('1 porcja');
    expect(fewer).toBeDisabled();
  });

  it('trzyma ekran włączony, dopóki przepis jest otwarty', async () => {
    const release = vi.fn();
    const keepAwake = vi.fn(() => release);
    const { router } = await renderDetails('/przepisy/butter', {
      wakeLock: { isSupported: () => true, keepAwake },
    });
    expect(await screen.findByText(/Ekran nie wygaśnie/)).toBeInTheDocument();
    // Efekt może się wykonać chwilę po pojawieniu się tekstu.
    await waitFor(() => {
      expect(keepAwake).toHaveBeenCalledTimes(1);
    });

    await router.navigate('/przepisy');
    await screen.findByRole('list', { name: 'Przepisy' });
    await waitFor(() => {
      expect(release).toHaveBeenCalledTimes(1);
    });
  });

  it('US-3.4: „Duplikuj” tworzy kopię i otwiera ją w edycji', async () => {
    const { router, user } = await renderDetails();
    await user.click(await screen.findByRole('button', { name: 'Duplikuj przepis' }));

    expect(await screen.findByRole('heading', { name: 'Edycja przepisu' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Nazwa')).toHaveValue('Butter chicken (kopia)');
    expect(router.state.location.pathname).not.toContain('/butter/');
  });

  it('bez Wake Lock nie pokazuje informacji o ekranie', async () => {
    await renderDetails();
    await screen.findByRole('heading', { name: 'Butter chicken' });
    expect(screen.queryByText(/Ekran nie wygaśnie/)).not.toBeInTheDocument();
  });

  it('otwiera przepis z listy i wraca do listy z filtrami', async () => {
    const { router, user } = await renderDetails('/przepisy?posilek=lunch');
    await user.click(await screen.findByRole('link', { name: /Butter chicken/ }));
    expect(await screen.findByRole('heading', { name: 'Butter chicken' })).toBeInTheDocument();
    // Zmiana porcji nie może zgubić ścieżki powrotu.
    await user.click(screen.getByRole('button', { name: 'Więcej porcji' }));

    await user.click(screen.getByRole('link', { name: 'Wróć' }));
    expect(await screen.findByRole('list', { name: 'Przepisy' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?posilek=lunch');
  });

  it('informuje o nieistniejącym przepisie', async () => {
    await renderDetails('/przepisy/brak');
    expect(await screen.findByText('Nie znaleziono przepisu.')).toBeInTheDocument();
  });
});
