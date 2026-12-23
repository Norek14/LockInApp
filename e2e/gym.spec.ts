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

test('siłownia: plan, zapis serii, przeładowanie w trakcie i zakończenie (US-10.4, US-10.5)', async ({
  page,
}) => {
  await page.goto('./#/silownia/plan/nowy');
  await page.getByLabel('Nazwa').fill('Dół A');
  await page.getByRole('button', { name: 'Dodaj ćwiczenie' }).click();
  await page.getByRole('button', { name: 'Dodaj nowe ćwiczenie' }).click();
  const form = page.getByRole('form', { name: 'Ćwiczenie' });
  await form.getByLabel('Nazwa').fill('Przysiad');
  await form.getByLabel('Partia').selectOption({ label: 'Czworogłowe' });
  await form.getByLabel('Ruch').selectOption({ label: 'Przysiad i suwnica' });
  await form.getByLabel('Ciężar (kg)').fill('80');
  await form.getByLabel('Powtórzenia').fill('8');
  await form.getByRole('button', { name: 'Zapisz' }).click();
  await page.getByRole('button', { name: 'Zapisz trening' }).click();
  await expect(page.getByRole('list', { name: 'Treningi w planie' })).toContainText('3 × 8–12');

  await page.getByRole('link', { name: 'Trening', exact: true }).click();
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  await expect(page.getByText('Ostatnio: 80 kg × 8')).toBeVisible();
  await page.getByRole('button', { name: 'Więcej – Ciężar (kg)' }).click();
  await page.getByRole('button', { name: 'Zapisz serię 1' }).click();
  const first = page.getByRole('button', { name: 'Popraw serię 1: 82,5 kg × 8' });
  await expect(first).toBeVisible();

  await page.reload();
  await expect(first).toBeVisible();
  await page.getByRole('button', { name: 'Zakończ trening' }).click();
  await page.getByRole('button', { name: 'Zakończ', exact: true }).click();
  await expect(page.getByText('Zapisano trening: 1 seria')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zacznij trening' })).toBeVisible();

  // US-10.8: historia i rekord z zapisanego treningu.
  await page.getByRole('link', { name: 'Historia treningów' }).click();
  await expect(page.getByRole('list', { name: 'Zakończone treningi' })).toContainText('Dół A');
  await page.getByRole('link', { name: 'Ćwiczenia' }).click();
  await page.getByRole('link', { name: /Przysiad/ }).click();
  await expect(page.getByRole('region', { name: 'Rekordy' })).toContainText('82,5 kg × 8');
  await expect(page.getByRole('list', { name: 'Historia' })).toContainText('Wynik startowy');

  // US-10.9: wykonane serie na tle planu.
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('link', { name: 'Bilans partii w tygodniu' }).click();
  await expect(page.getByRole('list', { name: 'Serie na partię' })).toContainText('1 z 3 serii');
});
