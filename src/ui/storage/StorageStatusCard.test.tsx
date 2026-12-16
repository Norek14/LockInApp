// @vitest-environment jsdom
import '../../test/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PersistenceState } from '../../application/ports';
import type { AppServices } from '../../application/services';
import { createTestServices } from '../../application/testing/test-services';
import { ServicesContext } from '../services/services-context';
import { StorageStatusCard } from './StorageStatusCard';

function renderCard(overrides: Partial<AppServices>) {
  render(
    <ServicesContext value={createTestServices(overrides)}>
      <StorageStatusCard />
    </ServicesContext>,
  );
}

const storage = (status: PersistenceState, afterRequest = status) => ({
  status: () => Promise.resolve(status),
  request: vi.fn(() => Promise.resolve(afterRequest)),
});

describe('StorageStatusCard', () => {
  it('pokazuje „Trwałe”, gdy przeglądarka przyznała trwałość', async () => {
    renderCard({ storage: storage('best-effort', 'persistent') });
    expect(await screen.findByText('Trwałe')).toBeInTheDocument();
  });

  it.each<PersistenceState>(['best-effort', 'unsupported'])(
    'pokazuje „Nietrwałe – rób kopie” dla %s',
    async (state) => {
      renderCard({ storage: storage(state) });
      expect(await screen.findByText('Nietrwałe – rób kopie')).toBeInTheDocument();
    },
  );

  it('prosi o trwałość przy wejściu na ekran', async () => {
    const s = storage('best-effort');
    renderCard({ storage: s });
    await screen.findByText('Nietrwałe – rób kopie');
    expect(s.request).toHaveBeenCalledOnce();
  });

  it('ostrzega, gdy aplikacja działa w karcie przeglądarki', async () => {
    renderCard({ environment: { isInstalledApp: () => false } });
    await screen.findByText('Trwałe');
    expect(screen.getByRole('note')).toHaveTextContent(
      'Otwórz LockIn z ikony na ekranie początkowym',
    );
  });

  it('nie ostrzega w zainstalowanej aplikacji', async () => {
    renderCard({ environment: { isInstalledApp: () => true } });
    await screen.findByText('Trwałe');
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });
});
