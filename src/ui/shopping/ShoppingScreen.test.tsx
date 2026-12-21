// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { TextSharer } from '../../application/ports';
import { adjustStock } from '../../application/pantry/adjust-stock';
import { setLowFlag } from '../../application/pantry/set-low-flag';
import { getOrCreateWeekPlan, setPlanItemPortions } from '../../application/plan/week-plan';
import { aProduct, aRecipe, anIngredient } from '../../application/testing/fixtures';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

/** Czwartek 24.12.2026 12:00 w Warszawie — tydzień 21–27 grudnia. */
const NOW = Date.parse('2026-12-24T12:00:00+01:00');

async function renderShopping({
  planned = true,
  share,
}: { planned?: boolean; share?: TextSharer } = {}) {
  const services = createDexieTestServices({
    clock: { now: () => NOW },
    ...(share && { share }),
  });
  await services.products.saveMany([
    aProduct({
      id: 'kurczak',
      name: 'Pierś z kurczaka',
      category: 'meat_fish',
      packageSize: 500,
    }),
    aProduct({ id: 'skyr', name: 'Skyr naturalny', category: 'dairy_eggs', packageSize: 450 }),
    aProduct({ id: 'oliwa', name: 'Oliwa', category: 'sauces_spices', isStaple: true }),
  ]);
  await services.recipes.save(aRecipe({ id: 'butter', name: 'Butter chicken' }));
  await services.recipes.replaceIngredients('butter', [
    anIngredient({ recipeId: 'butter', productId: 'kurczak', quantity: 200 }),
    anIngredient({ recipeId: 'butter', productId: 'skyr', quantity: 100 }),
    anIngredient({ recipeId: 'butter', productId: 'oliwa', quantity: 10 }),
  ]);
  if (planned) {
    const plan = await getOrCreateWeekPlan(services, '2026-12-21');
    if (!plan.ok) throw new Error(plan.error.message);
    await setPlanItemPortions(services, {
      weekPlanId: plan.value.id,
      recipeId: 'butter',
      portions: 4,
    });
  }
  await adjustStock(services, { productId: 'kurczak', quantity: '300' });
  await setLowFlag(services, { productId: 'oliwa', low: true });
  const router = createMemoryRouter(buildRoutes(defaultScreens), { initialEntries: ['/zakupy'] });
  render(
    <ServicesContext value={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ServicesContext>,
  );
  return { services, user: userEvent.setup() };
}

const section = (name: string) => screen.getByRole('list', { name });
const names = (name: string) =>
  within(section(name))
    .getAllByRole('listitem')
    .map((li) => li.textContent);

describe('Lista zakupów (US-7.1)', () => {
  it('liczy braki z planu i stanu, w opakowaniach, działami w kolejności sklepu', async () => {
    await renderShopping();

    const meat = await screen.findByRole('list', { name: 'Mięso i ryby' });
    expect(within(meat).getByRole('listitem')).toHaveTextContent(
      'Pierś z kurczaka1 opak. (~500 g), brakuje 500 g',
    );
    expect(names('Nabiał i jajka')).toEqual(['Skyr naturalny1 opak. (~450 g), brakuje 400 g']);
    expect(names('Sosy i przyprawy')).toEqual(['Oliwa1 opak. · kończy się']);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Mięso i ryby',
      'Nabiał i jajka',
      'Sosy i przyprawy',
    ]);
    expect(screen.getByText(/Zostało/)).toHaveTextContent('Zostało 3 z 3');
  });

  it('„Kupione” dodaje opakowania do spiżarni, odznaczenie cofa (US-7.2)', async () => {
    const { services, user } = await renderShopping();
    const box = await screen.findByRole('checkbox', { name: /Skyr naturalny/ });

    await user.click(box);
    await waitFor(() => {
      expect(box).toBeChecked();
    });
    expect(screen.getByText(/Zostało/)).toHaveTextContent('Zostało 2 z 3');
    const [check] = await services.shoppingChecks.listByPlan(
      (await services.weekPlans.getByWeekStart('2026-12-21'))?.id ?? '',
    );
    expect(check).toMatchObject({ productId: 'skyr', packages: 1, checkedAt: NOW });
    expect(await services.pantryStock.get('skyr')).toMatchObject({ quantity: 450 });
    // Pozycja zostaje na liście (choć stan pokrywa już plan) — na dole sekcji, jako kupiona.
    expect(names('Nabiał i jajka')).toEqual([
      'Skyr naturalnyKupione: 1 opak. (~450 g) — w spiżarni',
    ]);

    await user.click(box);
    await waitFor(() => {
      expect(box).not.toBeChecked();
    });
    expect(screen.getByText(/Zostało/)).toHaveTextContent('Zostało 3 z 3');
    expect(await services.pantryStock.get('skyr')).toMatchObject({ quantity: 0 });
  });

  it('odhaczony staple gasi „kończy się” w spiżarni', async () => {
    const { services, user } = await renderShopping();
    const box = await screen.findByRole('checkbox', { name: /Oliwa/ });
    await user.click(box);
    await waitFor(() => {
      expect(box).toBeChecked();
    });
    expect(names('Sosy i przyprawy')).toEqual(['OliwaKupione: 1 opak.']);
    expect(await services.pantryStock.get('oliwa')).toMatchObject({ lowFlag: false });
  });

  it('pusty plan: tylko staple z „kończy się”', async () => {
    await renderShopping({ planned: false });
    expect(await screen.findByRole('list', { name: 'Sosy i przyprawy' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Mięso i ryby' })).not.toBeInTheDocument();
  });

  it('gdy niczego nie brakuje: pusty stan z linkiem do planu', async () => {
    const { services, user } = await renderShopping({ planned: false });
    await screen.findByRole('list', { name: 'Sosy i przyprawy' });
    await setLowFlag(services, { productId: 'oliwa', low: false });
    expect(await screen.findByText('Nic do kupienia')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Przejdź do planu' }));
    expect(await screen.findByText('Plan na ten tydzień jest pusty')).toBeInTheDocument();
  });
});

describe('Edycja listy (US-7.3)', () => {
  it('zmiana z 1 na 2 opakowania i odhaczenie → w spiżarni +2 opakowania', async () => {
    const { services, user } = await renderShopping();
    const skyr = await within(
      await screen.findByRole('list', { name: 'Nabiał i jajka' }),
    ).findByRole('listitem');

    await user.click(within(skyr).getByRole('button', { name: 'Zmień liczbę: Skyr naturalny' }));
    const sheet = screen.getByRole('dialog', { name: 'Skyr naturalny' });
    expect(sheet).toHaveAccessibleDescription('Opakowanie: 1 kg');
    await user.click(within(sheet).getByRole('button', { name: 'Więcej opakowań' }));
    expect(within(sheet).getByText('2 opak. (~900 g)')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'Zapisz' }));

    await waitFor(() => {
      expect(names('Nabiał i jajka')).toEqual(['Skyr naturalny2 opak. (~900 g), brakuje 400 g']);
    });
    await user.click(within(section('Nabiał i jajka')).getByRole('checkbox'));
    await waitFor(async () => {
      expect((await services.pantryStock.get('skyr'))?.quantity).toBe(900);
    });
  });

  it('„Dodaj” → Banan, 6 opakowań: pozycja w dziale Warzywa i owoce, można ją usunąć', async () => {
    const { services, user } = await renderShopping();
    await services.products.save(
      aProduct({
        id: 'banan',
        name: 'Banan',
        category: 'produce',
        baseUnit: 'szt',
        packageSize: 1,
        packageLabel: '1 szt.',
      }),
    );

    await user.click(await screen.findByRole('button', { name: 'Dodaj' }));
    const picker = screen.getByRole('dialog', { name: 'Dodaj do listy' });
    expect(
      await within(picker).findByRole('button', { name: /Skyr naturalny.*Na liście/ }),
    ).toBeInTheDocument();
    await user.click(await within(picker).findByRole('button', { name: /^Banan/ }));

    const sheet = screen.getByRole('dialog', { name: 'Banan' });
    for (let i = 0; i < 5; i++) {
      await user.click(within(sheet).getByRole('button', { name: 'Więcej opakowań' }));
    }
    await user.click(within(sheet).getByRole('button', { name: 'Dodaj do listy' }));

    expect(await screen.findByText('Dodano do listy: Banan')).toBeInTheDocument();
    const produce = await screen.findByRole('list', { name: 'Warzywa i owoce' });
    expect(within(produce).getByRole('listitem')).toHaveTextContent(
      'Banan6 opak. (~6 szt.) · dodane ręcznie',
    );

    await user.click(within(produce).getByRole('button', { name: 'Zmień liczbę: Banan' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Banan' })).getByRole('button', {
        name: 'Usuń z listy',
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('list', { name: 'Warzywa i owoce' })).not.toBeInTheDocument();
    });
  });

  it('pozycje z planu nie mają „Usuń z listy”; staple i kupione — bez edycji', async () => {
    const { user } = await renderShopping();
    const meat = await screen.findByRole('list', { name: 'Mięso i ryby' });

    expect(
      within(section('Sosy i przyprawy')).queryByRole('button', { name: /Zmień liczbę/ }),
    ).not.toBeInTheDocument();
    await user.click(within(meat).getByRole('button', { name: 'Zmień liczbę: Pierś z kurczaka' }));
    expect(
      within(screen.getByRole('dialog')).queryByRole('button', { name: 'Usuń z listy' }),
    ).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(within(meat).getByRole('checkbox'));
    await waitFor(() => {
      expect(within(meat).getByRole('checkbox')).toBeChecked();
    });
    expect(within(meat).queryByRole('button', { name: /Zmień liczbę/ })).not.toBeInTheDocument();
  });
});

describe('Udostępnienie listy (US-7.4)', () => {
  it('„Udostępnij” wysyła nieodhaczone pozycje działami; bez arkusza — schowek', async () => {
    const shared: { title: string; text: string }[] = [];
    let outcome: 'shared' | 'copied' = 'shared';
    const { user } = await renderShopping({
      share: {
        share: (content) => {
          shared.push(content);
          return Promise.resolve(outcome);
        },
      },
    });
    const meat = await screen.findByRole('list', { name: 'Mięso i ryby' });
    await user.click(within(meat).getByRole('checkbox'));
    await waitFor(() => {
      expect(within(meat).getByRole('checkbox')).toBeChecked();
    });

    await user.click(screen.getByRole('button', { name: 'Udostępnij' }));

    expect(shared).toEqual([
      {
        title: 'Lista zakupów',
        text: [
          'Zakupy: 21–27 grudnia 2026',
          '',
          'Nabiał i jajka',
          '- Skyr naturalny — 1 opak. (~450 g)',
          '',
          'Sosy i przyprawy',
          '- Oliwa — 1 opak.',
        ].join('\n'),
      },
    ]);
    expect(screen.queryByText('Skopiowano listę do schowka')).not.toBeInTheDocument();

    outcome = 'copied';
    await user.click(screen.getByRole('button', { name: 'Udostępnij' }));
    expect(await screen.findByText('Skopiowano listę do schowka')).toBeInTheDocument();
  });
});

describe('Kontrola przed zakupami (US-4.4)', () => {
  it('karty „Zgadza się” / faktyczna ilość; lista przeliczona, data kontroli widoczna', async () => {
    const { services, user } = await renderShopping();
    const link = await screen.findByRole('link', { name: /Kontrola przed zakupami/ });
    await waitFor(() => {
      expect(link).toHaveTextContent('Sprawdź stan produktów z planu');
    });
    await user.click(link);

    // Tylko produkty z planu bez „zawsze w domu”, działami sklepu.
    const card = () => screen.getByRole('region', { name: /./ });
    expect(await screen.findByRole('heading', { name: 'Pierś z kurczaka' })).toBeInTheDocument();
    expect(screen.getByText('Produkt 1 z 2')).toBeInTheDocument();
    expect(card()).toHaveTextContent('W aplikacji: 300 g · na plan: 800 g');
    await user.click(screen.getByRole('button', { name: 'Zgadza się' }));

    expect(await screen.findByRole('heading', { name: 'Skyr naturalny' })).toBeInTheDocument();
    const field = screen.getByLabelText('Faktycznie mam (g)');
    await user.type(field, '1,5');
    await user.click(screen.getByRole('button', { name: 'Zapisz ilość' }));
    expect(field).toHaveAccessibleDescription('Wpisz liczbę całkowitą');
    await user.clear(field);
    await user.type(field, '450');
    await user.click(screen.getByRole('button', { name: 'Zapisz ilość' }));

    expect(await screen.findByText('Kontrola zakończona: 1 korekta')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Zakupy' })).toBeInTheDocument();
    const after = await screen.findByRole('link', { name: /Kontrola przed zakupami/ });
    await waitFor(() => {
      expect(after).toHaveTextContent(/Ostatnia: 24 grudnia 2026/);
    });
    // Skyr: 450 g pokrywa 400 g z planu — znika z listy.
    expect(screen.queryByRole('list', { name: 'Nabiał i jajka' })).not.toBeInTheDocument();
    const movements = await services.stockMovements.listByProduct('skyr');
    expect(movements.map((m) => [m.reason, m.delta])).toEqual([['ADJUST', 450]]);
    expect(await services.stockMovements.listByProduct('kurczak')).toHaveLength(1);
  });

  it('„Poprzedni produkt” pozwala poprawić odpowiedź przed zapisem', async () => {
    const { services, user } = await renderShopping();
    await user.click(await screen.findByRole('link', { name: /Kontrola przed zakupami/ }));
    await user.type(await screen.findByLabelText('Faktycznie mam (g)'), '100');
    await user.click(screen.getByRole('button', { name: 'Zapisz ilość' }));
    await user.click(await screen.findByRole('button', { name: 'Poprzedni produkt' }));

    const field = await screen.findByLabelText('Faktycznie mam (g)');
    expect(field).toHaveValue('100');
    await user.click(screen.getByRole('button', { name: 'Zgadza się' }));
    await user.click(await screen.findByRole('button', { name: 'Zgadza się' }));

    expect(await screen.findByText('Kontrola zakończona — stan się zgadza')).toBeInTheDocument();
    expect((await services.pantryStock.get('kurczak'))?.quantity).toBe(300);
  });
});
