// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { applyImport } from '../../application/import/apply-import';
import { NO_EXCLUSIONS } from '../../application/import/diff';
import { previewImport } from '../../application/import/preview-import';
import { ingredientRow, importFiles, recipeRow } from '../../application/import/test-data';
import type { ImportFiles } from '../../application/import/types';
import type { AppServices } from '../../application/services';
import { createTestServices } from '../../application/testing/test-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

function renderImport(services: AppServices = createTestServices()) {
  const router = createMemoryRouter(buildRoutes(defaultScreens), {
    initialEntries: ['/wiecej', '/wiecej/import'],
    initialIndex: 1,
  });
  render(
    <ServicesContext value={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ServicesContext>,
  );
  return { router, services };
}

const toFiles = (files: ImportFiles) =>
  Object.entries(files).map(([name, text]) => new File([text], name, { type: 'text/csv' }));

async function choose(user: ReturnType<typeof userEvent.setup>, files: ImportFiles | File[]) {
  await user.upload(
    screen.getByLabelText('Wybierz pliki CSV'),
    Array.isArray(files) ? files : toFiles(files),
  );
}

const importButton = () =>
  screen.getByRole('button', { name: /^(Importuj|Brak zmian|Importuję…)$/ });

describe('ImportScreen', () => {
  it('pokazuje podgląd z licznikami i po „Importuj” zapisuje dane', async () => {
    const user = userEvent.setup();
    const { router, services } = renderImport();

    await choose(user, importFiles());

    expect(await screen.findByTestId('count-Produkty-new')).toHaveTextContent('2');
    expect(screen.getByTestId('count-Przepisy-new')).toHaveTextContent('1');
    expect(await services.products.list()).toEqual([]);

    await user.click(importButton());

    expect(
      await screen.findByText(/Zaimportowano\. Produkty: 2 nowe\. Przepisy: 1 nowe\./),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/wiecej');
    expect(await services.products.list()).toHaveLength(2);
    expect(await services.recipes.list()).toHaveLength(1);
  });

  it('Anuluj wraca bez zapisu', async () => {
    const user = userEvent.setup();
    const { router, services } = renderImport();
    await choose(user, importFiles());
    await screen.findByTestId('count-Produkty-new');

    await user.click(screen.getByRole('button', { name: 'Anuluj' }));

    expect(router.state.location.pathname).toBe('/wiecej');
    expect(await services.products.list({ includeArchived: true })).toEqual([]);
  });

  it('błąd krytyczny: plik, wiersz i powód; „Importuj” nieaktywny', async () => {
    const user = userEvent.setup();
    renderImport();
    await choose(
      user,
      importFiles({
        ingredients: [ingredientRow(), ingredientRow({ product_slug: 'piers-kurczaka' })],
      }),
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'recipe_ingredients.csv, wiersz 3: produkt "piers-kurczaka" nie istnieje w products.csv',
    );
    expect(importButton()).toBeDisabled();
  });

  it('brakujący plik i pliki o innych nazwach', async () => {
    const user = userEvent.setup();
    renderImport();
    const files = importFiles();
    await choose(user, [
      new File([files['products.csv'] ?? ''], 'products.csv'),
      new File([files['recipes.csv'] ?? ''], 'Recipes.CSV'),
      new File(['x'], 'notatki.csv'),
    ]);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'recipe_ingredients.csv: brak pliku',
    );
    expect(screen.getByText(/Pominięto pliki o innych nazwach: notatki\.csv/)).toBeInTheDocument();
    expect(importButton()).toBeDisabled();
  });

  it('kopiuje listę problemów do schowka', async () => {
    const user = userEvent.setup();
    renderImport();
    await choose(user, importFiles({ recipes: [recipeRow({ prep_minutes: -1 })] }));
    await screen.findByRole('alert');

    await user.click(screen.getByRole('button', { name: 'Kopiuj do schowka' }));

    expect(await navigator.clipboard.readText()).toBe(
      'recipes.csv, wiersz 2, prep_minutes: czas przygotowania musi być ≥ 0',
    );
  });

  it('odznaczony przepis z grupy „Do archiwizacji” zostaje aktywny', async () => {
    const services = createTestServices();
    const seed = importFiles({
      recipes: [recipeRow(), recipeRow({ slug: 'stary-przepis', name: 'Stary przepis' })],
      ingredients: [
        ingredientRow(),
        ingredientRow({ product_slug: 'ryz-basmati', quantity: 70 }),
        ingredientRow({ recipe_slug: 'stary-przepis', product_slug: 'ryz-basmati', quantity: 50 }),
      ],
    });
    const seeded = await previewImport(services, seed);
    if (!seeded.plan) throw new Error('seed');
    await applyImport(services, seeded.plan, NO_EXCLUSIONS);

    const user = userEvent.setup();
    renderImport(services);
    await choose(user, importFiles());

    const recipes = await screen.findByRole('region', { name: 'Przepisy' });
    const checkbox = within(recipes).getByRole('checkbox', { name: /Stary przepis/ });
    expect(checkbox).toBeChecked();
    await user.click(checkbox);
    expect(importButton()).toHaveTextContent('Brak zmian');
    expect(importButton()).toBeDisabled();

    await user.click(checkbox);
    await user.click(importButton());
    await screen.findByText(/Przepisy: 1 zarchiwizowane/);
    expect((await services.recipes.list()).map((r) => r.slug)).toEqual(['kurczak-z-ryzem']);
  });
});
