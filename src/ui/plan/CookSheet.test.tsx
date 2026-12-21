// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { adjustStock } from '../../application/pantry/adjust-stock';
import { getOrCreateWeekPlan, setPlanItemPortions } from '../../application/plan/week-plan';
import { aProduct, aRecipe, anIngredient } from '../../application/testing/fixtures';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

/** Czwartek 24.12.2026 12:00 w Warszawie — tydzień 21–27 grudnia. */
const NOW = Date.parse('2026-12-24T12:00:00+01:00');

async function renderPlan(chicken = '1000') {
  const services = createDexieTestServices({ clock: { now: () => NOW } });
  await services.products.saveMany([
    aProduct({ id: 'kurczak', name: 'Pierś z kurczaka', kcal: 110, protein: 23 }),
    aProduct({ id: 'oliwa', name: 'Oliwa', isStaple: true }),
  ]);
  await services.recipes.save(aRecipe({ id: 'butter', name: 'Butter chicken', category: 'lunch' }));
  await services.recipes.replaceIngredients('butter', [
    anIngredient({ recipeId: 'butter', productId: 'kurczak', quantity: 200 }),
    anIngredient({ recipeId: 'butter', productId: 'oliwa', quantity: 10 }),
  ]);
  const plan = await getOrCreateWeekPlan(services, '2026-12-21');
  if (!plan.ok) throw new Error(plan.error.message);
  await setPlanItemPortions(services, {
    weekPlanId: plan.value.id,
    recipeId: 'butter',
    portions: 4,
  });
  await adjustStock(services, { productId: 'kurczak', quantity: chicken });
  const router = createMemoryRouter(buildRoutes(defaultScreens), { initialEntries: ['/plan'] });
  render(
    <ServicesContext value={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ServicesContext>,
  );
  return { services, user: userEvent.setup() };
}

const sheet = () => screen.getByRole('dialog', { name: 'Ugotowałem: Butter chicken' });
const row = () => screen.getByRole('listitem', { name: 'Butter chicken' });

describe('„Ugotowałem” w planie (US-5.1)', () => {
  it('domyślnie pozostałe porcje; zapis zdejmuje stan i pokazuje postęp', async () => {
    const { services, user } = await renderPlan();

    await user.click(await screen.findByRole('button', { name: 'Ugotowałem: Butter chicken' }));
    expect(within(sheet()).getByRole('group', { name: 'Ugotowane porcje' })).toHaveTextContent(
      '4 porcje',
    );
    const chicken = await within(sheet()).findByRole('listitem', { name: 'Pierś z kurczaka' });
    expect(chicken).toHaveTextContent('−800 g');
    expect(sheet()).toHaveTextContent('Bez zmian („zawsze w domu”): Oliwa');

    await user.click(within(sheet()).getByRole('button', { name: 'Mniej ugotowanych porcji' }));
    expect(
      await within(sheet()).findByRole('listitem', { name: 'Pierś z kurczaka' }),
    ).toHaveTextContent('−600 g');
    await user.click(within(sheet()).getByRole('button', { name: 'Ugotowałem 3 porcje' }));

    expect(await screen.findByText('Butter chicken: ugotowano 3 porcje')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await within(row()).findByText('3 z 4 ugotowanych')).toBeInTheDocument();
    expect(await services.pantryStock.get('kurczak')).toMatchObject({ quantity: 400 });

    await user.click(within(row()).getByRole('button', { name: 'Ugotowałem: Butter chicken' }));
    await user.click(within(sheet()).getByRole('button', { name: 'Ugotowałem 1 porcję' }));
    expect(await within(row()).findByText('Ugotowane')).toBeInTheDocument();
    expect(
      within(row()).queryByRole('button', { name: 'Ugotowałem: Butter chicken' }),
    ).not.toBeInTheDocument();
    expect(
      within(row()).getByRole('button', { name: 'Usuń z planu: Butter chicken' }),
    ).toBeDisabled();
  });

  it('ostrzega, gdy w spiżarni jest za mało — stan spadnie do 0', async () => {
    const { services, user } = await renderPlan('300');
    await user.click(await screen.findByRole('button', { name: 'Ugotowałem: Butter chicken' }));
    expect(
      await within(sheet()).findByRole('listitem', { name: 'Pierś z kurczaka' }),
    ).toHaveTextContent('W spiżarni 300 g — stan spadnie do 0');
    // US-5.4: zbiorcze ostrzeżenie z backlogu (4 porcje × 200 g = 800 g, w spiżarni 300 g).
    expect(within(sheet()).getByRole('note', { name: 'Braki w spiżarni' })).toHaveTextContent(
      'Brakuje: Pierś z kurczaka 500 g. Możesz mimo to potwierdzić',
    );

    await user.click(within(sheet()).getByRole('button', { name: 'Ugotowałem 4 porcje' }));
    expect(await screen.findByText('Butter chicken: ugotowano 4 porcje')).toBeInTheDocument();
    expect(await services.pantryStock.get('kurczak')).toMatchObject({ quantity: 0 });
  });

  it('US-5.3: „Cofnij” w powiadomieniu przywraca stan i liczbę ugotowanych porcji', async () => {
    const { services, user } = await renderPlan();
    await user.click(await screen.findByRole('button', { name: 'Ugotowałem: Butter chicken' }));
    await user.click(within(sheet()).getByRole('button', { name: 'Ugotowałem 4 porcje' }));
    expect(await screen.findByText('Butter chicken: ugotowano 4 porcje')).toBeInTheDocument();
    expect(await services.pantryStock.get('kurczak')).toMatchObject({ quantity: 200 });

    await user.click(screen.getByRole('button', { name: 'Cofnij' }));

    expect(await screen.findByText('Cofnięto gotowanie: Butter chicken')).toBeInTheDocument();
    expect(await within(row()).findByText(/0 z 4 ugotowanych/)).toBeInTheDocument();
    expect(await services.pantryStock.get('kurczak')).toMatchObject({ quantity: 1000 });
  });
});
