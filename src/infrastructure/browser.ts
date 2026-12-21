import type {
  AppEnvironment,
  FileSaver,
  PersistenceState,
  ScreenWakeLock,
  StoragePersistence,
  TextSharer,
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

function shareApi(): Pick<Navigator, 'share' | 'canShare'> | undefined {
  const nav = navigator as Partial<Pick<Navigator, 'share' | 'canShare'>>;
  return typeof nav.share === 'function' && typeof nav.canShare === 'function'
    ? (nav as Pick<Navigator, 'share' | 'canShare'>)
    : undefined;
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  // Safari potrzebuje chwili na rozpoczęcie pobierania, zanim adres zostanie zwolniony.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}

/**
 * Na iPhonie arkusz udostępniania daje „Zachowaj w Plikach” (iCloud Drive). Gdy przeglądarka
 * nie udostępnia plików tego typu albo odmówi (np. wygasł gest użytkownika) — zwykłe pobranie.
 */
export const browserFileSaver: FileSaver = {
  async save({ name, mimeType, content }) {
    const file = new File([content], name, { type: mimeType });
    const share = shareApi();
    if (share?.canShare({ files: [file] })) {
      try {
        await share.share({ files: [file], title: name });
        return 'saved';
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      }
    }
    download(file);
    return 'saved';
  },
};

/**
 * Tekst przez arkusz udostępniania (iPhone: Wiadomości, Notatki, kopiuj…); bez Web Share
 * albo przy odmowie przeglądarki — do schowka. Zamknięcie arkusza nie kopiuje.
 */
export const browserTextSharer: TextSharer = {
  async share({ title, text }) {
    const nav = navigator as Partial<Pick<Navigator, 'share' | 'clipboard'>>;
    if (typeof nav.share === 'function') {
      try {
        await nav.share({ title, text });
        return 'shared';
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      }
    }
    if (!nav.clipboard) throw new Error('Brak schowka');
    await nav.clipboard.writeText(text);
    return 'copied';
  },
};
