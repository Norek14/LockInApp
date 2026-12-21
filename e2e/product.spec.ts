import { expect, test } from '@playwright/test';

test('dodanie i edycja produktu z formularza (US-2.2)', async ({ page }) => {
  // Nowy produkt nie ma stanu — lista z widocznymi pustymi (US-4.1).
  await page.goto('./#/spizarnia?puste=1');
  // Pierwszy = „+” w nagłówku (drugi jest w pustym stanie listy).
  await page.getByRole('link', { name: 'Dodaj produkt' }).first().click();
  await expect(page.getByRole('heading', { name: 'Nowy produkt' })).toBeVisible();

  const form = page.getByRole('form', { name: 'Produkt' });
  await form.getByLabel('Nazwa').fill('Skyr naturalny');
  await form.getByLabel('Dział').selectOption({ label: 'Nabiał i jajka' });
  // Klawiatura numeryczna z przecinkiem na iPhonie.
  await expect(form.getByLabel('Białko (g)')).toHaveAttribute('inputmode', 'decimal');
  await form.getByLabel('Kalorie (kcal)').fill('63');
  await form.getByLabel('Białko (g)').fill('11');
  await form.getByLabel('Węglowodany (g)').fill('4');
  await form.getByLabel('Tłuszcz (g)').fill('0,2');
  await form.getByLabel('Opakowanie (g)').fill('450');
  await form.getByRole('button', { name: 'Zapisz' }).click();

  await expect(page.getByText('Dodano produkt')).toBeVisible();
  const list = page.getByRole('region', { name: 'Produkty' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('63 kcal · B 11 · W 4 · T 0,2');

  await list.getByRole('link', { name: /Skyr naturalny/ }).click();
  await expect(page.getByRole('heading', { name: 'Edycja produktu' })).toBeVisible();
  await form.getByLabel('Kalorie (kcal)').fill('65');
  await form.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByText('Zapisano zmiany')).toBeVisible();
  await expect(list).toContainText('65 kcal');

  // US-4.2: korekta stanu z panelu — +1 opakowanie (450 g).
  await list.getByRole('button', { name: 'Zmień stan: Skyr naturalny' }).click();
  const sheet = page.getByRole('dialog', { name: 'Skyr naturalny' });
  await expect(sheet.getByLabel('Stan (g)')).toHaveAttribute('inputmode', 'numeric');
  await sheet.getByRole('button', { name: 'Dodaj opakowanie (450 g)' }).click();
  await sheet.getByRole('button', { name: 'Zapisz stan' }).click();
  await expect(page.getByText('Skyr naturalny: 450 g')).toBeVisible();
  await expect(list.getByRole('button', { name: 'Zmień stan: Skyr naturalny' })).toHaveText(
    '450 g',
  );

  // Po przeładowaniu dane zostają w IndexedDB; produkt ze stanem widać bez „Pokaż puste”.
  await page.goto('./#/spizarnia');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Produkty' })).toContainText('Skyr naturalny');
  await expect(page.getByRole('region', { name: 'Produkty' })).toContainText('450 g');
});
