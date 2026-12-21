// @vitest-environment jsdom
import '../../test/dom';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { getOrCreateWeekPlan, setPlanItemPortions } from '../../application/plan/week-plan';
import { aRecipe } from '../../application/testing/fixtures';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

/** Czwartek 24.12.2026 12:00 w Warszawie. */
const NOW = Date.parse('2026-12-24T12:00:00+01:00');

function renderApp(path: string) {
  const services = createDexieTestServices({ clock: { now: () => NOW } });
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

const form = () => screen.getByRole('form', { name: 'Cele dzienne' });
const field = (label: string) => within(form()).getByLabelText(label);
const carbs = () => within(form()).getByRole('status', { name: 'Węglowodany (g)' });

describe('TargetsScreen', () => {
  it('pokazuje domyślne cele, wylicza węglowodany i zapisuje w settings', async () => {
    const { services, router, user } = renderApp('/wiecej');

    const link = await screen.findByRole('link', {
      name: /Cele dzienne.*2500 kcal · B 190 · W 278 · T 70 · 4 posiłki/,
    });
    await user.click(link);
    await screen.findByRole('form', { name: 'Cele dzienne' });
    expect(field('Kalorie (kcal)')).toHaveValue('2500');
    expect(field('Białko (g)')).toHaveValue('190');
    expect(field('Tłuszcz (g)')).toHaveValue('70');
    expect(field('Posiłki dziennie')).toHaveValue('4');
    expect(carbs()).toHaveTextContent('278');

    await user.clear(field('Kalorie (kcal)'));
    await user.type(field('Kalorie (kcal)'), '2200');
    expect(carbs()).toHaveTextContent('203');
    await user.clear(field('Posiłki dziennie'));
    await user.type(field('Posiłki dziennie'), '5');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Zapisano cele')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/wiecej');
    expect(await services.settings.get('macroTargets')).toEqual({
      kcal: 2200,
      protein: 190,
      fat: 70,
      carbs: 203,
    });
    expect(await services.settings.get('mealsPerDay')).toBe(5);
    expect(
      await screen.findByRole('link', { name: /2200 kcal · B 190 · W 203 · T 70 · 5 posiłków/ }),
    ).toBeInTheDocument();
  });

  it('pokazuje błędy przy polach i nie zapisuje', async () => {
    const { services, user } = renderApp('/wiecej/cele');
    await screen.findByRole('form', { name: 'Cele dzienne' });

    await user.clear(field('Tłuszcz (g)'));
    await user.type(field('Tłuszcz (g)'), '250');
    await user.clear(field('Posiłki dziennie'));
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(field('Tłuszcz (g)')).toHaveAccessibleDescription(
      'Białko i tłuszcz dają więcej kalorii niż cel',
    );
    expect(field('Posiłki dziennie')).toHaveAccessibleDescription('Wymagane');
    expect(carbs()).toHaveTextContent('0');
    expect(await services.settings.get('macroTargets')).toBeUndefined();

    await user.click(screen.getByRole('button', { name: 'Przywróć domyślne' }));
    expect(field('Tłuszcz (g)')).toHaveValue('70');
    expect(carbs()).toHaveTextContent('278');
  });

  it('z bilansu planu otwiera cele i wraca do tego samego tygodnia', async () => {
    const { services, router, user } = renderApp('/wiecej');
    await services.recipes.save(aRecipe({ id: 'owsianka', name: 'Owsianka' }));
    const plan = await getOrCreateWeekPlan(services, '2026-12-28');
    if (!plan.ok) throw new Error(plan.error.message);
    await setPlanItemPortions(services, {
      weekPlanId: plan.value.id,
      recipeId: 'owsianka',
      portions: 2,
    });
    await act(() => router.navigate('/plan?tydzien=2026-12-28'));

    const balance = await screen.findByRole('region', { name: 'Bilans makro' });
    await user.click(within(balance).getByRole('link', { name: 'Zmień cele' }));
    await screen.findByRole('form', { name: 'Cele dzienne' });
    await user.clear(field('Białko (g)'));
    await user.type(field('Białko (g)'), '160');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Bilans makro' })).toHaveTextContent('/ 160 g');
    });
    expect(router.state.location.search).toBe('?tydzien=2026-12-28');
  });
});
