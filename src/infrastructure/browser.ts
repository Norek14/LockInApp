import type { AppEnvironment, PersistenceState, StoragePersistence } from '../application/ports';

const toState = (persisted: boolean): PersistenceState =>
  persisted ? 'persistent' : 'best-effort';

function storageManager(): StorageManager | undefined {
  // Starsze WebKity i niektóre webview nie mają StorageManager mimo typów DOM.
  const storage = (navigator as { storage?: Partial<StorageManager> }).storage;
  return typeof storage?.persist === 'function' ? (storage as StorageManager) : undefined;
}

export const browserStoragePersistence: StoragePersistence = {
  async status() {
    const storage = storageManager();
    return storage ? toState(await storage.persisted()) : 'unsupported';
  },
  async request() {
    const storage = storageManager();
    if (!storage) return 'unsupported';
    try {
      return toState(await storage.persist());
    } catch {
      return 'best-effort';
    }
  },
};

export const browserEnvironment: AppEnvironment = {
  isInstalledApp: () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    // Safari/WebKit na iOS (także Chrome na iOS) — niestandardowa flaga.
    (navigator as Navigator & { standalone?: boolean }).standalone === true,
};
