// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { AppServices } from '../../application/services';
import { aProduct } from '../../application/testing/fixtures';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-21T12:00:00+01:00');

async function renderPlan(seed: (services: AppServices) => Promise<void>) {
  const services = createDexieTestServices({ clock: { now: () => NOW } });
  await seed(services);
  const router = createMemoryRouter(buildRoutes(defaultScreens), { initialEntries: ['/plan'] });
  render(
    <ServicesContext value={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ServicesContext>,
  );
  await screen.findByRole('heading', { name: 'Plan' });
  return { services, user: userEvent.setup() };
}

const banner = () => screen.findByRole('region', { name: 'Zrób kopię zapasową' });

describe('BackupReminderBanner (US-8.3)', () => {
  it('kopia sprzed 10 dni: baner na Planie, „Przypomnij za 3 dni” go ukrywa', async () => {
    const { services, user } = await renderPlan(async (s) => {
      await s.products.save(aProduct());
      await s.settings.set('lastBackupAt', NOW - 10 * DAY);
    });

    const region = await banner();
    expect(region).toHaveTextContent('Ostatnia kopia 10 dni temu.');
    await user.click(within(region).getByRole('button', { name: 'Przypomnij za 3 dni' }));

    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Zrób kopię zapasową' })).not.toBeInTheDocument();
    });
    expect(await services.settings.get('backupReminderSnoozedUntil')).toBe(NOW + 3 * DAY);
  });

  it('nigdy nie było kopii: eksport z banera zapisuje kopię i baner znika', async () => {
    const { services, user } = await renderPlan(async (s) => {
      await s.products.save(aProduct());
    });

    const region = await banner();
    expect(region).toHaveTextContent('Nie masz jeszcze kopii');
    await user.click(within(region).getByRole('button', { name: 'Eksportuj kopię' }));

    expect(
      await screen.findByText('Zapisano kopię: kuchnia-backup-2026-12-21.json'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Zrób kopię zapasową' })).not.toBeInTheDocument();
    });
    expect(await services.settings.get('lastBackupAt')).toBe(NOW);
  });

  it.each([
    ['świeża kopia', NOW - 2 * DAY],
    ['pusta baza', undefined],
  ])('%s — bez banera', async (_, lastBackupAt) => {
    await renderPlan(async (s) => {
      if (lastBackupAt !== undefined) {
        await s.products.save(aProduct());
        await s.settings.set('lastBackupAt', lastBackupAt);
      }
    });
    await waitFor(() => {
      expect(screen.queryByText('Wczytuję plan…')).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('region', { name: 'Zrób kopię zapasową' })).not.toBeInTheDocument();
  });
});
