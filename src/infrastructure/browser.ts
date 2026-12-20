import type {
  AppEnvironment,
  PersistenceState,
  ScreenWakeLock,
  StoragePersistence,
} from '../application/ports';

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

function wakeLockApi(): WakeLock | undefined {
  const api = (navigator as { wakeLock?: Partial<WakeLock> }).wakeLock;
  return typeof api?.request === 'function' ? (api as WakeLock) : undefined;
}

export const browserWakeLock: ScreenWakeLock = {
  isSupported: () => wakeLockApi() !== undefined,
  keepAwake() {
    const api = wakeLockApi();
    if (!api) return () => undefined;

    let active = true;
    let sentinel: WakeLockSentinel | undefined;
    const acquire = async () => {
      try {
        const next = await api.request('screen');
        if (active) sentinel = next;
        else await next.release();
      } catch {
        // Odmowa (np. tryb oszczędzania baterii) — ekran po prostu wygaśnie jak zwykle.
      }
    };
    // Przeglądarka zwalnia blokadę, gdy aplikacja schodzi w tło; po powrocie bierzemy ją ponownie.
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && (sentinel?.released ?? true)) void acquire();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    void acquire();
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void sentinel?.release().catch(() => undefined);
      sentinel = undefined;
    };
  },
};
