import { expect, test, type Page } from '@playwright/test';

async function setKcal(page: Page, kcal: string) {
  await page.goto('./#/wiecej');
  await page.getByRole('link', { name: /Cele dzienne/ }).click();
  const form = page.getByRole('form', { name: 'Cele dzienne' });
  await form.getByLabel('Kalorie (kcal)').fill(kcal);
  await form.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByText('Zapisano cele')).toBeVisible();
}

test('eksport kopii i przywrócenie danych z pliku (US-8.1, US-8.2)', async ({ page }) => {
  await setKcal(page, '2200');

  await page.goto('./#/wiecej');
  await expect(page.getByRole('link', { name: /Kopia zapasowa/ })).toContainText(
    'Jeszcze nie zrobiona',
  );
  await page.getByRole('link', { name: /Kopia zapasowa/ }).click();
  await expect(page.getByText('Nie masz jeszcze kopii zapasowej')).toBeVisible();

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Eksportuj kopię' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^kuchnia-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const backupPath = await download.path();
  await expect(page.getByText(/^Ostatnia kopia: /)).toBeVisible();

  // Zmiana po kopii — przywrócenie ma ją cofnąć.
  await setKcal(page, '3000');

  await page.goto('./#/wiecej/kopia');
  const input = page.getByLabel('Wybierz plik kopii');
  await input.setInputFiles({
    name: 'inny.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"hello":"world"}'),
  });
  await expect(page.getByRole('alert')).toHaveText(
    'To nie jest plik kopii LockIn. Bieżące dane pozostały bez zmian.',
  );

  await input.setInputFiles(backupPath);
  const dialog = page.getByRole('dialog', { name: 'Zastąpić wszystkie dane?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Zastąp dane' }).click();
  await expect(page.getByText(/^Przywrócono kopię z /)).toBeVisible();

  await page.goto('./#/wiecej');
  await expect(page.getByRole('link', { name: /Cele dzienne/ })).toContainText('2200 kcal');
});
