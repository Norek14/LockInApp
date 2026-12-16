import { expect, test, type Page } from '@playwright/test';

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Główna nawigacja' }).getByRole('link', { name });

/** Pierwsze uruchomienie z siecią: czekamy, aż service worker przejmie stronę. */
async function installApp(page: Page) {
  await page.goto('./');
  await expect(heading(page)).toHaveText('Plan');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

test('manifest i ikony do instalacji na ekranie początkowym', async ({ page, request }) => {
  await page.goto('./');

  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toBeTruthy();
  const manifest = (await (await request.get(manifestHref ?? '')).json()) as {
    name: string;
    short_name: string;
    display: string;
    icons: { src: string; sizes: string }[];
  };
  expect(manifest).toMatchObject({ short_name: 'LockIn', display: 'standalone' });
  expect(manifest.icons.map((i) => i.sizes)).toEqual(
    expect.arrayContaining(['192x192', '512x512']),
  );

  const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  const iconResponse = await request.get(appleIcon ?? '');
  expect(iconResponse.headers()['content-type']).toBe('image/png');
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute(
    'content',
    'yes',
  );
});

test('po pierwszym uruchomieniu wszystkie ekrany działają bez sieci', async ({ page, context }) => {
  await installApp(page);
  await context.setOffline(true);

  await page.reload();
  await expect(heading(page)).toHaveText('Plan');

  for (const name of ['Spiżarnia', 'Przepisy', 'Zakupy', 'Więcej']) {
    await tab(page, name).click();
    await expect(heading(page)).toHaveText(name);
  }

  // Zimny start offline bezpośrednio na podstronę.
  await page.goto('./#/zakupy');
  await expect(heading(page)).toHaveText('Zakupy');
});
