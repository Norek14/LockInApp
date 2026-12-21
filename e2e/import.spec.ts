import { expect, test, type Page } from '@playwright/test';

const FIXTURES = ['products.csv', 'recipes.csv', 'recipe_ingredients.csv'].map(
  (name) => `tests/fixtures/${name}`,
);

async function openImport(page: Page) {
  await page.goto('./#/wiecej');
  await page.getByRole('link', { name: 'Import z arkusza' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Import z arkusza');
  await page.getByLabel('Wybierz pliki CSV').setInputFiles(FIXTURES);
}

test('import fixture’ów z arkusza: podgląd, zapis i ponowny import bez zmian', async ({ page }) => {
  test.setTimeout(90_000);
  await openImport(page);

  await expect(page.getByTestId('count-Produkty-new')).toHaveText('68');
  await expect(page.getByTestId('count-Przepisy-new')).toHaveText('41');
  await expect(page.getByText('Ostrzeżenia (4) – import jest możliwy')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);

  await page.getByRole('button', { name: 'Importuj' }).click();
  // IndexedDB w WebKit z Playwright na Windows: ~15 ms na zapis (300 zapisów ≈ 4,6 s), na iOS dużo szybciej.
  await expect(page.getByText('Zaimportowano. Produkty: 68 nowe. Przepisy: 41 nowe.')).toBeVisible({
    timeout: 30_000,
  });
  await expect(page).toHaveURL(/#\/wiecej$/);

  await openImport(page);
  await expect(page.getByTestId('count-Produkty-unchanged')).toHaveText('68');
  await expect(page.getByTestId('count-Przepisy-unchanged')).toHaveText('41');
  await expect(page.getByRole('button', { name: 'Brak zmian' })).toBeDisabled();

  // US-2.1 / US-4.1: zaimportowany katalog w Spiżarni. Import nie dotyka stanu, więc widać
  // tylko 9 produktów „zawsze w domu”; reszta jest pod „Pokaż puste”.
  await page.getByRole('link', { name: 'Spiżarnia' }).click();
  const list = page.getByRole('region', { name: 'Produkty' });
  await expect(list.getByRole('listitem')).toHaveCount(9);
  await expect(list.getByRole('listitem').first()).toContainText('zawsze w domu');
  // US-4.3: „Kończy się” jednym stuknięciem.
  const oil = list.getByRole('button', { name: 'Kończy się: Oliwa / olej' });
  await oil.click();
  await expect(oil).toHaveAttribute('aria-pressed', 'true');
  await expect(oil).toHaveText('Kończy się');
  await page.getByRole('button', { name: /^Pokaż puste/ }).click();
  await expect(list.getByRole('listitem')).toHaveCount(68);
  await expect(list.getByRole('list', { name: 'Nabiał i jajka' })).toContainText('brak');
  await page.getByRole('searchbox', { name: 'Szukaj produktu' }).fill('SKYR');
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: 'Wyczyść wyszukiwanie' }).click();
  await expect(page.getByRole('searchbox', { name: 'Szukaj produktu' })).toHaveValue('');
  await page.getByRole('button', { name: /^Nabiał i jajka/ }).click();
  await expect(list.getByRole('listitem')).toHaveCount(14);

  // US-3.1: lista przepisów z makro liczonym z zaimportowanych produktów.
  await page.getByRole('link', { name: 'Przepisy' }).click();
  const recipes = page.getByRole('list', { name: 'Przepisy' });
  await expect(recipes.getByRole('listitem')).toHaveCount(41);
  await page.getByLabel('Sortuj').selectOption({ label: 'Białko na 100 kcal' });
  await expect(recipes.getByRole('listitem').first()).toContainText('Serek wiejski (opakowanie)');
  await expect(recipes.getByRole('listitem').first()).toContainText('160 kcal · 24 g białka');
  await page.getByRole('button', { name: 'Obiad' }).click();
  await expect(page.getByRole('button', { name: 'Obiad' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Do mrożenia' }).click();
  await expect(recipes.getByRole('listitem')).toHaveCount(8);

  // US-3.2: szczegóły przepisu ze skalowaniem porcji.
  await recipes.getByRole('link', { name: /Butter chicken proteinowy/ }).click();
  await expect(page.getByRole('heading', { name: 'Butter chicken proteinowy' })).toBeVisible();
  const ingredients = page.getByRole('list', { name: 'Składniki' });
  await expect(ingredients.getByRole('listitem')).toHaveCount(8);
  await expect(
    ingredients.getByRole('listitem').filter({ hasText: 'Pierś z kurczaka' }),
  ).toContainText('250 g');
  await page.getByRole('button', { name: 'Więcej porcji' }).click();
  await page.getByRole('button', { name: 'Więcej porcji' }).click();
  await expect(page.getByRole('group', { name: 'Liczba porcji' })).toContainText('3 porcje');
  await expect(
    ingredients.getByRole('listitem').filter({ hasText: 'Pierś z kurczaka' }),
  ).toContainText('750 g');
  await page.getByRole('link', { name: 'Wróć' }).click();
  await expect(recipes.getByRole('listitem')).toHaveCount(8);

  // US-6.1: plan tygodnia w porcjach.
  await page.getByRole('link', { name: 'Plan' }).click();
  await expect(page.getByText('Plan na ten tydzień jest pusty')).toBeVisible();
  await page.getByRole('button', { name: 'Dodaj przepis' }).click();
  const picker = page.getByRole('dialog', { name: 'Dodaj do planu' });
  await picker.getByRole('searchbox', { name: 'Szukaj przepisu' }).fill('butter');
  await picker.getByRole('button', { name: /Butter chicken proteinowy/ }).click();
  const item = page.getByRole('listitem', { name: 'Butter chicken proteinowy' });
  await expect(item).toContainText('797 kcal');
  for (let i = 0; i < 3; i++) {
    await item.getByRole('button', { name: 'Więcej porcji: Butter chicken proteinowy' }).click();
  }
  await expect(item).toContainText('0 z 4 ugotowanych');
  // US-6.2: bilans dzienny względem domyślnego celu (797 kcal × 4 porcje / 7 dni).
  const balance = page.getByRole('region', { name: 'Bilans makro' });
  await expect(balance.getByRole('listitem', { name: 'Kalorie' })).toContainText('455 / 2500 kcal');
  await expect(balance).toContainText('Brakuje ok. 24 posiłków do pełnego tygodnia');
  await page.getByRole('button', { name: 'Następny tydzień' }).click();
  await expect(page.getByText('Plan na ten tydzień jest pusty')).toBeVisible();
  await page.getByRole('button', { name: 'Wróć do bieżącego tygodnia' }).click();
  await expect(item).toContainText('4 porcje');

  // US-5.1: „Ugotowałem” — po imporcie spiżarnia jest pusta, więc panel ostrzega o brakach.
  await item.getByRole('button', { name: 'Ugotowałem: Butter chicken proteinowy' }).click();
  const cook = page.getByRole('dialog', { name: 'Ugotowałem: Butter chicken proteinowy' });
  await expect(cook.getByRole('listitem').first()).toContainText('stan spadnie do 0');
  await cook.getByRole('button', { name: 'Mniej ugotowanych porcji' }).click();
  await cook.getByRole('button', { name: 'Ugotowałem 3 porcje' }).click();
  await expect(page.getByText('Butter chicken proteinowy: ugotowano 3 porcje')).toBeVisible();
  await expect(item).toContainText('3 z 4 ugotowanych');

  // US-7.1: lista zakupów z 1 pozostałej porcji + oliwa z „kończy się”.
  await page.getByRole('link', { name: 'Zakupy' }).click();
  const meat = page.getByRole('list', { name: 'Mięso i ryby' });
  await expect(meat).toContainText('Pierś z kurczaka');
  await expect(meat).toContainText('brakuje 250 g');
  await expect(page.getByRole('list', { name: 'Sypkie i konserwy' })).toContainText(
    'Oliwa / olej1 opak. · kończy się',
  );
  await expect(page.getByText(/^Zostało/)).toHaveText('Zostało 9 z 9');
  // Pole odzwierciedla zapis w bazie (live query), więc czekamy na zaznaczenie.
  const chicken = meat.getByRole('checkbox', { name: /Pierś z kurczaka/ });
  await chicken.click();
  await expect(chicken).toBeChecked();
  await expect(page.getByText(/^Zostało/)).toHaveText('Zostało 8 z 9');
  await expect(meat).toContainText('Kupione: 1 opak. (~500 g) — w spiżarni');

  // US-7.2: zakup trafił do spiżarni (+500 g), a oliwa po zakupie nie „kończy się”.
  await page.getByRole('link', { name: 'Spiżarnia' }).click();
  await expect(page.getByRole('button', { name: 'Zmień stan: Pierś z kurczaka' })).toHaveText(
    '500 g',
  );
  await page.getByRole('link', { name: 'Zakupy' }).click();
  const oilBox = page.getByRole('checkbox', { name: /Oliwa \/ olej/ });
  await oilBox.click();
  await expect(oilBox).toBeChecked();
  await page.getByRole('link', { name: 'Spiżarnia' }).click();
  await expect(page.getByRole('button', { name: 'Kończy się: Oliwa / olej' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );

  // US-7.3: ręczna pozycja spoza planu w swoim dziale.
  await page.getByRole('link', { name: 'Zakupy' }).click();
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  const addPicker = page.getByRole('dialog', { name: 'Dodaj do listy' });
  await addPicker.getByRole('searchbox', { name: 'Szukaj produktu' }).fill('banan');
  await addPicker.getByRole('button', { name: /^Banan/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Banan' });
  await sheet.getByRole('button', { name: 'Więcej opakowań' }).click();
  await sheet.getByRole('button', { name: 'Dodaj do listy' }).click();
  await expect(page.getByRole('list', { name: 'Warzywa i owoce' })).toContainText(
    'Banan2 opak. (~240 g) · dodane ręcznie',
  );
  await expect(page.getByText(/^Zostało/)).toHaveText('Zostało 8 z 10');
});
