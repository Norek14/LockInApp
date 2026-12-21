// @vitest-environment jsdom
import '../../test/dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { FileToSave, SaveFileOutcome } from '../../application/ports';
import { aProduct } from '../../application/testing/fixtures';
import { createDexieTestServices } from '../../test/dexie-services';
import { buildRoutes } from '../navigation/routes';
import { defaultScreens } from '../screens';
import { ServicesContext } from '../services/services-context';
import { ToastProvider } from '../toast/ToastProvider';

/** Poniedziałek 21.12.2026 14:05 w Warszawie. */
const NOW = Date.parse('2026-12-21T14:05:00+01:00');

function renderApp(path: string, outcome: SaveFileOutcome = 'saved') {
  const saved: FileToSave[] = [];
  const services = createDexieTestServices({
    clock: { now: () => NOW },
    files: {
      save: (file) => {
        saved.push(file);
        return Promise.resolve(outcome);
      },
    },
  });
  const router = createMemoryRouter(buildRoutes(defaultScreens), { initialEntries: [path] });
  render(
    <ServicesContext value={services}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ServicesContext>,
  );
  return { services, saved, user: userEvent.setup() };
}

describe('BackupScreen — eksport', () => {
  it('z „Więcej”: eksport zapisuje plik z danymi i pokazuje datę ostatniej kopii', async () => {
    const { services, saved, user } = renderApp('/wiecej');
    await services.products.save(aProduct({ slug: 'ryz', name: 'Ryż' }));

    await user.click(
      await screen.findByRole('link', { name: /Kopia zapasowa.*Jeszcze nie zrobiona/ }),
    );
    expect(await screen.findByText('Nie masz jeszcze kopii zapasowej')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Eksportuj kopię' }));

    expect(
      await screen.findByText('Zapisano kopię: kuchnia-backup-2026-12-21.json'),
    ).toBeInTheDocument();
    expect(await screen.findByText(/^Ostatnia kopia: 21 grudnia 2026.*14:05$/)).toBeInTheDocument();
    expect(saved.map((f) => f.name)).toEqual(['kuchnia-backup-2026-12-21.json']);
    expect(saved[0]?.content).toContain('"slug": "ryz"');

    await user.click(screen.getByRole('link', { name: 'Wróć' }));
    expect(
      await screen.findByRole('link', { name: /Kopia zapasowa.*Ostatnia: 21\.12\.2026/ }),
    ).toBeInTheDocument();
  });

  it('zamknięcie arkusza udostępniania: bez komunikatu i bez daty kopii', async () => {
    const { services, saved, user } = renderApp('/wiecej/kopia', 'cancelled');

    await user.click(await screen.findByRole('button', { name: 'Eksportuj kopię' }));

    await screen.findByRole('button', { name: 'Eksportuj kopię' });
    expect(saved).toHaveLength(1);
    expect(screen.queryByText(/Zapisano kopię/)).not.toBeInTheDocument();
    expect(screen.getByText('Nie masz jeszcze kopii zapasowej')).toBeInTheDocument();
    expect(await services.settings.get('lastBackupAt')).toBeUndefined();
  });
});
