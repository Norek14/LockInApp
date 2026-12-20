// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { aProduct, aRecipe, anIngredient } from '../../application/testing/fixtures';
import { createTestServices } from '../../application/testing/test-services';
import type { Recipe } from '../../domain/model';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';

const CHICKEN = aProduct({ id: 'kurczak', kcal: 110, protein: 23, carbs: 0, fat: 1.5 });
const RICE = aProduct({ id: 'ryz', kcal: 350, protein: 7, carbs: 78, fat: 1 });
const OATS = aProduct({ id: 'owsiane', kcal: 370, protein: 13, carbs: 60, fat: 7, archivedAt: 1 });

const RECIPES: Recipe[] = [
  aRecipe({
    id: 'butter',
    name: 'Butter chicken',
    category: 'lunch',
    freezable: true,
    prepMinutes: 40,
  }),
  aRecipe({
    id: 'salatka',
    name: 'Sałatka z kurczakiem',
    category: 'lunch',
    freezable: false,
    prepMinutes: 15,
  }),
  aRecipe({
    id: 'owsianka',
    name: 'Owsianka',
    category: 'breakfast',
    taste: 'sweet',
    freezable: false,
    prepMinutes: 5,
  }),
  aRecipe({ id: 'stary', name: 'Stary przepis', archivedAt: 1 }),
];

async function renderRecipes(path = '/przepisy', recipes: Recipe[] = RECIPES) {
  const services = createTestServices();
  await services.products.saveMany([CHICKEN, RICE, OATS]);
  await services.recipes.saveMany(recipes);
  // Butter chicken: 200 g kurczaka + 80 g ryżu = 500 kcal, 51,6 g B (10,3 g / 100 kcal)
  await services.recipes.replaceIngredients('butter', [
    anIngredient({ recipeId: 'butter', productId: 'kurczak', quantity: 200 }),
    anIngredient({ recipeId: 'butter', productId: 'ryz', quantity: 80 }),
  ]);
  // Sałatka: 150 g kurczaka = 165 kcal, 34,5 g B (20,9 g / 100 kcal)
  await services.recipes.replaceIngredients('salatka', [
    anIngredient({ recipeId: 'salatka', productId: 'kurczak', quantity: 150 }),
  ]);
  // Owsianka: 60 g płatków (produkt zarchiwizowany — nadal liczony) = 222 kcal, 7,8 g B
  await services.recipes.replaceIngredients('owsianka', [
    anIngredient({ recipeId: 'owsianka', productId: 'owsiane', quantity: 60 }),
  ]);
  const router = createMemoryRouter(buildRoutes(defaultScreens), { initialEntries: [path] });
  render(
    <ServicesContext value={services}>
      <RouterProvider router={router} />
    </ServicesContext>,
  );
  return { router, user: userEvent.setup() };
}

const cards = async () =>
  within(await screen.findByRole('list', { name: 'Przepisy' })).getAllByRole('listitem');
const names = async () =>
  (await cards()).map(
    (card) => within(card).getByText(/./, { selector: 'span.font-medium' }).textContent,
  );

describe('RecipesScreen', () => {
  it('pokazuje aktywne przepisy z kcal i białkiem na porcję oraz czasem', async () => {
    await renderRecipes();
    expect(await names()).toEqual(['Butter chicken', 'Owsianka', 'Sałatka z kurczakiem']);
    const [butter, oats] = await cards();
    expect(butter).toHaveTextContent('500 kcal · 51,6 g białka / porcja');
    expect(butter).toHaveTextContent('40 min');
    expect(butter).toHaveTextContent('Do mrożenia');
    expect(oats).toHaveTextContent('222 kcal · 7,8 g białka');
  });

  it('„Obiad” + „Do mrożenia” zostawia tylko obiady do mrożenia', async () => {
    const { router, user } = await renderRecipes();
    await user.click(await screen.findByRole('button', { name: 'Obiad' }));
    await user.click(screen.getByRole('button', { name: 'Do mrożenia' }));

    expect(await names()).toEqual(['Butter chicken']);
    expect(screen.getByText('1 z 3')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?posilek=lunch&mrozenie=1');
  });

  it('sortuje po białku na 100 kcal od najwyższej gęstości', async () => {
    const { user } = await renderRecipes();
    await user.selectOptions(await screen.findByLabelText('Sortuj'), 'Białko na 100 kcal');

    expect(await names()).toEqual(['Sałatka z kurczakiem', 'Butter chicken', 'Owsianka']);
    expect((await cards())[0]).toHaveTextContent('20,9 g B / 100 kcal');
  });

  it('odtwarza filtry z adresu i pozwala je wyczyścić', async () => {
    const { user } = await renderRecipes('/przepisy?smak=sweet&czas=15&q=kurczak');
    expect(await screen.findByText('Brak przepisów pasujących do filtrów.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Słodkie' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Wyczyść filtry' }));
    expect(await names()).toHaveLength(3);
    expect(screen.getByRole('searchbox', { name: 'Szukaj przepisu' })).toHaveValue('');
  });

  it('filtruje po czasie przygotowania', async () => {
    const { user } = await renderRecipes();
    await user.click(await screen.findByRole('button', { name: 'Do 15 min' }));
    expect(await names()).toEqual(['Owsianka', 'Sałatka z kurczakiem']);
  });

  it('pusty katalog przepisów kieruje do importu', async () => {
    await renderRecipes('/przepisy', []);
    expect(await screen.findByText('Brak przepisów')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Import z arkusza' })).toHaveAttribute(
      'href',
      '/wiecej/import',
    );
  });
});
