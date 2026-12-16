import { describe, expect, it, vi } from 'vitest';
import type { PersistenceState, StoragePersistence } from '../ports';
import { ensurePersistentStorage } from './ensure-persistent-storage';

const fakeStorage = (status: PersistenceState, afterRequest: PersistenceState) => {
  const storage = {
    status: vi.fn(() => Promise.resolve(status)),
    request: vi.fn(() => Promise.resolve(afterRequest)),
  } satisfies StoragePersistence;
  return storage;
};

describe('ensurePersistentStorage', () => {
  it('nie prosi ponownie, gdy dane są już trwałe', async () => {
    const storage = fakeStorage('persistent', 'persistent');
    expect(await ensurePersistentStorage(storage)).toBe('persistent');
    expect(storage.request).not.toHaveBeenCalled();
  });

  it.each<PersistenceState>(['persistent', 'best-effort'])(
    'prosi o trwałość i zwraca wynik prośby (%s)',
    async (granted) => {
      const storage = fakeStorage('best-effort', granted);
      expect(await ensurePersistentStorage(storage)).toBe(granted);
      expect(storage.request).toHaveBeenCalledOnce();
    },
  );

  it('nie prosi, gdy przeglądarka nie wspiera API', async () => {
    const storage = fakeStorage('unsupported', 'unsupported');
    expect(await ensurePersistentStorage(storage)).toBe('unsupported');
    expect(storage.request).not.toHaveBeenCalled();
  });
});
