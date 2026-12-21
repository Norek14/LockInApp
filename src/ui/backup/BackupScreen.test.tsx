// @vitest-environment jsdom
import '../../test/dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { FileToSave, SaveFileOutcome } from '../../application/ports';
import { BACKUP_FORMAT } from '../../application/backup/backup-file';
import { aProduct, aStock } from '../../application/testing/fixtures';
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

const backupFile = (tables: object, name = 'kuchnia-backup-2026-12-01.json') =>
  new File(
    [
      JSON.stringify({
        format: BACKUP_FORMAT,
        schemaVersion: 1,
        exportedAt: Date.parse('2026-12-01T08:30:00+01:00'),
        tables,
      }),
    ],
    name,
    { type: 'application/json' },
  );

describe('BackupScreen — przywracanie', () => {
  it('poprawny plik: potwierdzenie z podsumowaniem, po „Zastąp dane” spiżarnia z kopii', async () => {
    const { services, user } = renderApp('/wiecej/kopia');
    await services.products.save(aProduct({ slug: 'stary', name: 'Stary produkt' }));
    const rice = aProduct({ slug: 'ryz', name: 'Ryż z kopii' });

    await user.upload(
      await screen.findByLabelText('Wybierz plik kopii'),
      backupFile({ products: [rice], pantryStock: [aStock({ productId: rice.id })] }),
    );

    const dialog = await screen.findByRole('dialog', { name: 'Zastąpić wszystkie dane?' });
    expect(dialog).toHaveAccessibleDescription(
      /^Kopia z 1 grudnia 2026.*08:30: 1 produkt, 0 przepisów, 0 planów tygodnia\./,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Zastąp dane' }));

    expect(await screen.findByText(/^Przywrócono kopię z 1 grudnia 2026/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText(/^Ostatnia kopia: 1 grudnia 2026/)).toBeInTheDocument();
    expect((await services.products.list()).map((p) => p.name)).toEqual(['Ryż z kopii']);

    await user.click(screen.getByRole('link', { name: 'Wróć' }));
    await user.click(await screen.findByRole('link', { name: 'Spiżarnia' }));
    expect(await screen.findByText('Ryż z kopii')).toBeInTheDocument();
    expect(screen.queryByText('Stary produkt')).not.toBeInTheDocument();
  });

  it('„Anuluj” w potwierdzeniu nic nie zmienia', async () => {
    const { services, user } = renderApp('/wiecej/kopia');
    await services.products.save(aProduct({ slug: 'stary' }));

    await user.upload(await screen.findByLabelText('Wybierz plik kopii'), backupFile({}));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Anuluj' }),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await services.products.getBySlug('stary')).toBeDefined();
  });

  it('obcy albo uszkodzony plik: błąd, bez potwierdzenia, dane nienaruszone', async () => {
    const { services, user } = renderApp('/wiecej/kopia');
    await services.products.save(aProduct({ slug: 'stary' }));
    const input = await screen.findByLabelText('Wybierz plik kopii');

    await user.upload(input, new File(['{"hello": "world"}'], 'inny.json'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'To nie jest plik kopii LockIn. Bieżące dane pozostały bez zmian.',
    );

    await user.upload(input, backupFile({ products: [{ id: 'x' }] }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Plik kopii jest uszkodzony (products, wiersz 1, slug)',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await services.products.getBySlug('stary')).toBeDefined();
  });
});
