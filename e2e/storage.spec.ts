import { expect, test } from '@playwright/test';

test('Więcej pokazuje status przechowywania i ostrzeżenie dla karty przeglądarki', async ({
  page,
}) => {
  await page.goto('./#/wiecej');

  await expect(page.getByTestId('storage-status')).toHaveText(/^(Trwałe|Nietrwałe – rób kopie)$/);
  // Test uruchamia stronę w karcie, nie z ekranu początkowego.
  await expect(page.getByRole('note')).toContainText('Otwórz LockIn z ikony');
});
