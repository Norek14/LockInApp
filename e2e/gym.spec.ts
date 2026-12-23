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

test('siłownia: plan wczytany z pliku (US-10.11)', async ({ page }) => {
  await page.goto('./#/silownia/plan');
  await page.getByLabel('Wybierz plik planu').setInputFiles({
    name: 'plan.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'lockin-training-plan',
        version: 1,
        exercises: [
          {
            name: 'Suwnica',
            muscle: 'quads',
            pattern: 'squat',
            weightStepKg: 5,
            lastResult: [{ kg: 100, reps: 8 }],
          },
        ],
        workouts: [
          { name: 'Nogi', exercises: [{ name: 'Suwnica', sets: 3, repMin: 6, repMax: 8 }] },
        ],
      }),
    ),
  });
  const sheet = page.getByRole('dialog', { name: 'Wczytać plan?' });
  await expect(sheet).toContainText('Nowe ćwiczenia: 1. Nowe treningi: Nogi.');
  await sheet.getByRole('button', { name: 'Wczytaj' }).click();
  await expect(page.getByRole('list', { name: 'Treningi w planie' })).toContainText('3 × 6–8');
  await page.getByRole('link', { name: 'Trening', exact: true }).click();
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  await expect(page.getByText('Ostatnio: 100 kg × 8')).toBeVisible();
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

  // US-10.13: koszykówka obok treningów w historii.
  await page.getByRole('link', { name: 'Dodaj koszykówkę lub tlen' }).click();
  await page.getByLabel('Rodzaj').selectOption({ label: 'Koszykówka' });
  await page.getByLabel('Czas (min)').fill('90');
  await page.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByText('Dodano aktywność')).toBeVisible();

  // US-10.8: historia i rekord z zapisanego treningu.
  await page.getByRole('link', { name: 'Historia treningów' }).click();
  await expect(page.getByRole('list', { name: 'Zakończone treningi' })).toContainText('Dół A');
  await expect(page.getByRole('list', { name: 'Zakończone treningi' })).toContainText('90 min');
  await page.getByRole('link', { name: 'Ćwiczenia' }).click();
  await page.getByRole('link', { name: /Przysiad/ }).click();
  await expect(page.getByRole('region', { name: 'Rekordy' })).toContainText('82,5 kg × 8');
  await expect(page.getByRole('list', { name: 'Historia' })).toContainText('Wynik startowy');

  // US-10.9: wykonane serie na tle planu.
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('link', { name: 'Bilans partii w tygodniu' }).click();
  await expect(page.getByRole('list', { name: 'Serie na partię' })).toContainText('1 z 3 serii');
});
