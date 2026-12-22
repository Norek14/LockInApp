// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { getOrCreateWeekPlan, setPlanItemPortions } from '../../application/plan/week-plan';
import { anIngredient, aProduct, aRecipe } from '../../application/testing/fixtures';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

/** Czwartek 24.12.2026 — bieżący tydzień od 21 grudnia. */
const NOW = Date.parse('2026-12-24T12:00:00+01:00');

async function renderApp(path: string) {
  const services = createDexieTestServices({ clock: { now: () => NOW } });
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

describe('Archiwizacja przepisu (US-3.5)', () => {
  it('przepis w bieżącym planie: ostrzeżenie, po potwierdzeniu znika z kolejnych tygodni', async () => {
    const { services, router, user } = await renderApp('/przepisy/butter');
    for (const week of ['2026-12-21', '2026-12-28']) {
      const plan = await getOrCreateWeekPlan(services, week);
      if (!plan.ok) throw new Error(plan.error.message);
      await setPlanItemPortions(services, {
        weekPlanId: plan.value.id,
        recipeId: 'butter',
        portions: 4,
      });
    }

    await user.click(await screen.findByRole('button', { name: 'Archiwizuj przepis' }));
    const dialog = await screen.findByRole('dialog', { name: 'Zarchiwizować „Butter chicken”?' });
    expect(dialog).toHaveAccessibleDescription(
      'Jest w planie tego tygodnia (ugotowane 0 z 4 porcji) — tam zostanie. Zniknie z 1 planu kolejnych tygodni.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Archiwizuj' }));

    expect(await screen.findByText('Zarchiwizowano: Butter chicken')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/przepisy');
    const next = await services.weekPlans.getByWeekStart('2026-12-28');
    expect(await services.weekPlans.listItems(next?.id ?? '')).toEqual([]);
    const current = await services.weekPlans.getByWeekStart('2026-12-21');
    expect(await services.weekPlans.listItems(current?.id ?? '')).toHaveLength(1);

    await user.click(screen.getByRole('link', { name: 'Więcej' }));
    await user.click(await screen.findByRole('link', { name: /Archiwum/ }));
    const list = await screen.findByRole('list', { name: 'Przepisy' });
    await user.click(within(list).getByRole('button', { name: 'Przywróć: Butter chicken' }));
    expect(await screen.findByText('Brak zarchiwizowanych przepisów')).toBeInTheDocument();
    expect((await services.recipes.list()).map((r) => r.name)).toEqual(['Butter chicken']);
  });

  it('przepis spoza planu: archiwizacja bez pytania, „Przywróć przepis” w szczegółach', async () => {
    const { services, user } = await renderApp('/przepisy/butter');

    await user.click(await screen.findByRole('button', { name: 'Archiwizuj przepis' }));

    expect(await screen.findByText('Zarchiwizowano: Butter chicken')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await services.recipes.list()).toEqual([]);
  });
});
