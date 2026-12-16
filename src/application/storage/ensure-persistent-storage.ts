import type { PersistenceState, StoragePersistence } from '../ports';

/** Prosi o trwałe przechowywanie tylko wtedy, gdy jeszcze go nie ma; bezpieczne do wielokrotnego wołania. */
export async function ensurePersistentStorage(
  storage: StoragePersistence,
): Promise<PersistenceState> {
  const current = await storage.status();
  if (current !== 'best-effort') return current;
  return storage.request();
}
