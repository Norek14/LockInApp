import { expect, test } from '@playwright/test';

test('cele dzienne z automatycznymi węglowodanami (US-6.3)', async ({ page }) => {
  await page.goto('./#/wiecej');
  await page.getByRole('link', { name: /Cele dzienne/ }).click();
  await expect(page.getByRole('heading', { name: 'Cele dzienne' })).toBeVisible();

  const form = page.getByRole('form', { name: 'Cele dzienne' });
  const carbs = form.getByRole('status', { name: 'Węglowodany (g)' });
  await expect(form.getByLabel('Kalorie (kcal)')).toHaveValue('2500');
  await expect(form.getByLabel('Kalorie (kcal)')).toHaveAttribute('inputmode', 'numeric');
  await expect(carbs).toHaveText('278');

  await form.getByLabel('Kalorie (kcal)').fill('2200');
  await form.getByLabel('Białko (g)').fill('180');
  await expect(carbs).toHaveText('213');
  await form.getByLabel('Posiłki dziennie').fill('3');
  await form.getByRole('button', { name: 'Zapisz' }).click();

  await expect(page.getByText('Zapisano cele')).toBeVisible();
  await expect(page.getByRole('link', { name: /Cele dzienne/ })).toContainText(
    '2200 kcal · B 180 · W 213 · T 70 · 3 posiłki',
  );

  // Cele przetrwają przeładowanie (IndexedDB).
  await page.reload();
  await expect(page.getByRole('link', { name: /Cele dzienne/ })).toContainText('2200 kcal');
});
