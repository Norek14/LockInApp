import { expect, test } from '@playwright/test';

test('siłownia: przełączenie trybu i ćwiczenie z wynikiem startowym (US-10.2, US-10.3)', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'Przejdź do siłowni' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trening');

  await page.getByRole('link', { name: 'Ćwiczenia' }).click();
  await page.getByRole('link', { name: 'Dodaj ćwiczenie' }).click();
  const form = page.getByRole('form', { name: 'Ćwiczenie' });
  await form.getByLabel('Nazwa').fill('Lat pulldown');
  await form.getByLabel('Partia').selectOption({ label: 'Plecy' });
  await form.getByLabel('Ruch').selectOption({ label: 'Ściąganie z góry i podciąganie' });
  await form.getByLabel('Ciężar (kg)').fill('50');
  await form.getByLabel('Powtórzenia').fill('10');
  await form.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByRole('list', { name: 'Plecy' })).toContainText('50 kg × 10');

  // Po ponownym uruchomieniu: ostatni tryb i zapisane dane.
  await page.goto('./');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trening');
  await page.getByRole('link', { name: 'Ćwiczenia' }).click();
  await expect(page.getByRole('list', { name: 'Plecy' })).toContainText('Lat pulldown');
});
