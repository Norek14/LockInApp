// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { aProduct, aRecipe, anIngredient } from '../../application/testing/fixtures';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

/** Czwartek 24.12.2026 12:00 w Warszawie — tydzień 21–27 grudnia. */
const NOW = Date.parse('2026-12-24T12:00:00+01:00');

async function renderPlan(path = '/plan') {
  const services = createDexieTestServices({ clock: { now: () => NOW } });
  // Świeża kopia — bez banera „Zrób kopię zapasową” (testowany osobno).
  await services.settings.set('lastBackupAt', NOW);
  await services.products.save(
    aProduct({ id: 'kurczak', kcal: 110, protein: 23, carbs: 0, fat: 1.5 }),
  );
  await services.recipes.saveMany([
    aRecipe({ id: 'butter', name: 'Butter chicken', category: 'lunch' }),
    aRecipe({ id: 'owsianka', name: 'Owsianka', category: 'breakfast' }),
  ]);
  await services.recipes.replaceIngredients('butter', [
    anIngredient({ recipeId: 'butter', productId: 'kurczak', quantity: 200 }),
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

async function addRecipe(user: ReturnType<typeof userEvent.setup>, name: string) {
  const buttons = await screen.findAllByRole('button', { name: 'Dodaj przepis' });
  await user.click(buttons[0] ?? screen.getByRole('main'));
  const picker = screen.getByRole('dialog', { name: 'Dodaj do planu' });
  await user.click(await within(picker).findByRole('button', { name: new RegExp(name) }));
}

describe('PlanScreen', () => {
  it('tworzy pusty plan bieżącego tygodnia od poniedziałku', async () => {
    const { services } = await renderPlan();
    expect(await screen.findByText('Plan na ten tydzień jest pusty')).toBeInTheDocument();
    expect(screen.getByText('21–27 grudnia 2026')).toBeInTheDocument();
    expect(screen.getByText('Ten tydzień')).toBeInTheDocument();
    expect(await services.weekPlans.getByWeekStart('2026-12-21')).toBeDefined();
  });

  it('dodaje przepis, ustawia 4 porcje stepperem i usuwa pozycję', async () => {
    const { services, user } = await renderPlan();
    await addRecipe(user, 'Butter chicken');

    const row = await screen.findByRole('listitem', { name: 'Butter chicken' });
    expect(row).toHaveTextContent('220 kcal · 46 g B / porcja');
    expect(row).toHaveTextContent('0 z 1 ugotowanych');
    const more = within(row).getByRole('button', { name: 'Więcej porcji: Butter chicken' });
    for (let i = 0; i < 3; i++) await user.click(more);

    // Stepper pokazuje 4 od razu (optymistycznie); reszta po zapisie do bazy.
    expect(within(row).getByText('4 porcje')).toBeInTheDocument();
    await waitFor(() => {
      expect(row).toHaveTextContent('0 z 4 ugotowanych');
    });
    expect(screen.getByText('1 przepis · 4 porcje')).toBeInTheDocument();
    const plan = await services.weekPlans.getByWeekStart('2026-12-21');
    expect(await services.weekPlans.listItems(plan?.id ?? '')).toMatchObject([
      { recipeId: 'butter', portions: 4, portionsDone: 0 },
    ]);

    await user.click(within(row).getByRole('button', { name: 'Usuń z planu: Butter chicken' }));
    expect(await screen.findByText('Plan na ten tydzień jest pusty')).toBeInTheDocument();
  });

  it('grupuje pozycje wg posiłku i nie dubluje przepisu', async () => {
    const { user } = await renderPlan();
    await addRecipe(user, 'Butter chicken');
    await screen.findByRole('listitem', { name: 'Butter chicken' });
    await addRecipe(user, 'Owsianka');
    await screen.findByRole('listitem', { name: 'Owsianka' });

    const sections = screen.getAllByRole('region').map((s) => s.getAttribute('aria-label'));
    expect(sections).toEqual(['Bilans makro', 'Śniadanie', 'Obiad']);

    await addRecipe(user, 'Butter chicken');
    expect(
      await screen.findByText('Butter chicken jest już w planie — zmień liczbę porcji'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem', { name: 'Butter chicken' })).toHaveLength(1);
  });

  it('następny tydzień ma osobny plan, a „Wróć do bieżącego” wraca', async () => {
    const { router, user } = await renderPlan();
    await addRecipe(user, 'Butter chicken');
    await screen.findByRole('listitem', { name: 'Butter chicken' });

    await user.click(screen.getByRole('button', { name: 'Następny tydzień' }));
    expect(await screen.findByText('28 grudnia 2026 – 3 stycznia 2027')).toBeInTheDocument();
    expect(await screen.findByText('Plan na ten tydzień jest pusty')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?tydzien=2026-12-28');

    await user.click(screen.getByRole('button', { name: 'Wróć do bieżącego tygodnia' }));
    expect(await screen.findByRole('listitem', { name: 'Butter chicken' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
  });

  it('nie pozwala zejść poniżej ugotowanych porcji ani usunąć takiej pozycji', async () => {
    const { services } = await renderPlan('/plan?tydzien=2026-12-23');
    // Dowolny dzień w adresie wskazuje tydzień od poniedziałku.
    expect(await screen.findByText('21–27 grudnia 2026')).toBeInTheDocument();
    const plan = await services.weekPlans.getByWeekStart('2026-12-21');
    await services.weekPlans.saveItem({
      id: 'item',
      weekPlanId: plan?.id ?? '',
      recipeId: 'butter',
      portions: 4,
      portionsDone: 4,
    });

    const row = await screen.findByRole('listitem', { name: 'Butter chicken' });
    expect(row).toHaveTextContent('4 z 4 ugotowanych');
    expect(within(row).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '4');
    expect(
      within(row).getByRole('button', { name: 'Mniej porcji: Butter chicken' }),
    ).toBeDisabled();
    expect(
      within(row).getByRole('button', { name: 'Usuń z planu: Butter chicken' }),
    ).toBeDisabled();
  });

  it('otwiera przepis z planu i wraca do planu', async () => {
    const { router, user } = await renderPlan('/plan?tydzien=2026-12-28');
    await addRecipe(user, 'Butter chicken');
    await user.click(await screen.findByRole('link', { name: 'Butter chicken' }));
    expect(await screen.findByRole('heading', { name: 'Butter chicken' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Wróć' }));
    expect(await screen.findByText('28 grudnia 2026 – 3 stycznia 2027')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/plan');
  });

  it('pokazuje średnie dzienne makro względem domyślnego celu i brakujące posiłki', async () => {
    const { services } = await renderPlan();
    const plan = await services.weekPlans.getByWeekStart('2026-12-21');
    // Butter chicken: 220 kcal, 46 g B, 0 g W, 3 g T na porcję × 14 porcji = 3080 kcal → 440/dzień.
    await services.weekPlans.saveItem({
      id: 'item',
      weekPlanId: plan?.id ?? '',
      recipeId: 'butter',
      portions: 14,
      portionsDone: 0,
    });

    const balance = await screen.findByRole('region', { name: 'Bilans makro' });
    const kcal = within(balance).getByRole('listitem', { name: 'Kalorie' });
    expect(kcal).toHaveTextContent('440 / 2500 kcal−2060');
    expect(within(kcal).getByRole('meter')).toHaveAttribute('aria-valuenow', '440');
    expect(within(balance).getByRole('listitem', { name: 'Białko' })).toHaveTextContent(
      '92 / 190 g−98',
    );
    expect(within(balance).getByRole('listitem', { name: 'Węglowodany' })).toHaveTextContent(
      '0 / 278 g',
    );
    expect(balance).toHaveTextContent('Brakuje ok. 14 posiłków do pełnego tygodnia (4 dziennie).');
  });

  it('używa celów z ustawień i nie podpowiada przy pełnym tygodniu', async () => {
    const { services } = await renderPlan();
    await services.settings.set('macroTargets', { kcal: 440, protein: 100, carbs: 50, fat: 3 });
    await services.settings.set('mealsPerDay', 2);
    const plan = await services.weekPlans.getByWeekStart('2026-12-21');
    await services.weekPlans.saveItem({
      id: 'item',
      weekPlanId: plan?.id ?? '',
      recipeId: 'butter',
      portions: 14,
      portionsDone: 0,
    });

    const balance = await screen.findByRole('region', { name: 'Bilans makro' });
    await waitFor(() => {
      expect(within(balance).getByRole('listitem', { name: 'Kalorie' })).toHaveTextContent(
        '440 / 440 kcal±0',
      );
    });
    // 92 g białka przy celu 100 g: −8% — w tolerancji 10%.
    expect(within(balance).getByRole('listitem', { name: 'Białko' })).toHaveTextContent('−8');
    expect(balance).not.toHaveTextContent('Brakuje');
  });
});

describe('Kopiowanie planu (US-6.4)', () => {
  it('pusty tydzień: „Kopiuj poprzedni tydzień” kopiuje pozycje i pomija zarchiwizowane', async () => {
    const { services, user } = await renderPlan('/plan?tydzien=2026-12-28');
    await services.recipes.save(aRecipe({ id: 'stary', name: 'Stary przepis', archivedAt: 5 }));
    const plan = { id: 'poprzedni', weekStart: '2026-12-21', updatedAt: NOW };
    await services.weekPlans.save(plan);
    for (const [recipeId, portions] of [
      ['butter', 4],
      ['owsianka', 5],
      ['stary', 2],
    ] as const) {
      await services.weekPlans.saveItem({
        id: `i-${recipeId}`,
        weekPlanId: plan.id,
        recipeId,
        portions,
        portionsDone: 2,
      });
    }

    await user.click(
      await screen.findByRole('button', { name: 'Kopiuj poprzedni tydzień (3 przepisy)' }),
    );

    expect(
      await screen.findByText('Skopiowano 2 przepisy z poprzedniego tygodnia'),
    ).toBeInTheDocument();
    expect(screen.getByText('Pominięto zarchiwizowane: Stary przepis')).toBeInTheDocument();
    expect(await screen.findByRole('listitem', { name: 'Butter chicken' })).toHaveTextContent(
      '0 z 4 ugotowanych',
    );
    expect(screen.getByRole('listitem', { name: 'Owsianka' })).toHaveTextContent(
      '0 z 5 ugotowanych',
    );
  });

  it('bez planu w poprzednim tygodniu przycisku nie ma', async () => {
    await renderPlan();
    expect(await screen.findByText('Plan na ten tydzień jest pusty')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Kopiuj poprzedni tydzień/ }),
    ).not.toBeInTheDocument();
  });
});
