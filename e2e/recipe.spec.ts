import { expect, test } from '@playwright/test';

test('nowy przepis z produktem dodanym w pickerze, potem edycja (US-3.3)', async ({ page }) => {
  await page.goto('./#/przepisy');
  await page.getByRole('link', { name: 'Dodaj przepis' }).click();
  const form = page.getByRole('form', { name: 'Przepis' });
  await form.getByLabel('Nazwa').fill('Jajecznica');
  await form.getByLabel('Posiłek').selectOption({ label: 'Śniadanie' });
  await form.getByLabel('Czas (min)').fill('10');

  // Bez składników zapis jest zablokowany.
  await form.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByRole('alert')).toHaveText('Dodaj co najmniej jeden składnik');

  await form.getByRole('button', { name: 'Dodaj składnik' }).click();
  await page.getByRole('searchbox', { name: 'Szukaj produktu' }).fill('Jajka L');
  await page.getByRole('button', { name: 'Dodaj nowy produkt' }).click();
  const product = page.getByRole('dialog', { name: 'Nowy produkt' });
  await product.getByLabel('Dział').selectOption({ label: 'Nabiał i jajka' });
  await product.getByText('szt.', { exact: true }).click();
  await product.getByLabel('Waga 1 szt. (g)').fill('60');
  await product.getByLabel('Kalorie (kcal)').fill('140');
  await product.getByLabel('Białko (g)').fill('12,6');
  await product.getByLabel('Węglowodany (g)').fill('0,8');
  await product.getByLabel('Tłuszcz (g)').fill('9,9');
  await product.getByLabel('Opakowanie (szt.)').fill('10');
  await product.getByRole('button', { name: 'Zapisz' }).click();

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await form.getByLabel('Jajka L', { exact: true }).fill('3');
  await expect(page.getByLabel('Makro na porcję')).toContainText('252 kcal');
  await form.getByRole('button', { name: 'Zapisz' }).click();

  await expect(page.getByRole('heading', { name: 'Jajecznica' })).toBeVisible();
  const ingredients = page.getByRole('list', { name: 'Składniki' });
  await expect(ingredients).toContainText('3 szt.');

  await page.getByRole('link', { name: 'Edytuj przepis' }).click();
  await form.getByLabel('Jajka L', { exact: true }).fill('4');
  await form.getByRole('button', { name: 'Zapisz' }).click();
  await expect(ingredients).toContainText('4 szt.');

  await page.getByRole('link', { name: 'Wróć' }).click();
  await expect(page.getByRole('list', { name: 'Przepisy' })).toContainText('336 kcal');
});
