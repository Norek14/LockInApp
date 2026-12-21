// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  browserEnvironment,
  browserStoragePersistence,
  browserTextSharer,
  browserWakeLock,
} from './browser';

const stubStorage = (storage: Partial<StorageManager> | undefined) => {
  Object.defineProperty(navigator, 'storage', { value: storage, configurable: true });
};

const stubDisplayMode = (standalone: boolean) => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: standalone, media: query }));
};

describe('browserStoragePersistence', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'storage');
  });

  it('zwraca unsupported bez StorageManager', async () => {
    stubStorage(undefined);
    expect(await browserStoragePersistence.status()).toBe('unsupported');
    expect(await browserStoragePersistence.request()).toBe('unsupported');
  });

  it('mapuje persisted/persist na stan', async () => {
    stubStorage({
      persisted: () => Promise.resolve(false),
      persist: () => Promise.resolve(true),
    });
    expect(await browserStoragePersistence.status()).toBe('best-effort');
    expect(await browserStoragePersistence.request()).toBe('persistent');
  });

  it('błąd persist() traktuje jako brak trwałości', async () => {
    stubStorage({
      persisted: () => Promise.resolve(false),
      persist: () => Promise.reject(new Error('odmowa')),
    });
    expect(await browserStoragePersistence.request()).toBe('best-effort');
  });
});

describe('browserEnvironment', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'standalone');
  });

  it('rozpoznaje tryb standalone', () => {
    stubDisplayMode(true);
    expect(browserEnvironment.isInstalledApp()).toBe(true);
  });

  it('rozpoznaje flagę navigator.standalone z iOS', () => {
    stubDisplayMode(false);
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    expect(browserEnvironment.isInstalledApp()).toBe(true);
  });

  it('karta przeglądarki to nie aplikacja zainstalowana', () => {
    stubDisplayMode(false);
    expect(browserEnvironment.isInstalledApp()).toBe(false);
  });
});

describe('browserWakeLock', () => {
  const setVisibility = (state: DocumentVisibilityState) => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  function stubWakeLock(request: () => Promise<WakeLockSentinel>) {
    const spy = vi.fn(request);
    Object.defineProperty(navigator, 'wakeLock', { value: { request: spy }, configurable: true });
    return spy;
  }
  const aSentinel = () => {
    const sentinel = { released: false, release: vi.fn(() => Promise.resolve()) };
    sentinel.release.mockImplementation(() => {
      sentinel.released = true;
      return Promise.resolve();
    });
    return sentinel;
  };

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'wakeLock');
    Reflect.deleteProperty(document, 'visibilityState');
  });

  it('bez Wake Lock API nic nie robi', () => {
    expect(browserWakeLock.isSupported()).toBe(false);
    expect(() => {
      browserWakeLock.keepAwake()();
    }).not.toThrow();
  });

  it('bierze blokadę, odnawia ją po powrocie do aplikacji i zwalnia', async () => {
    const sentinels = [aSentinel(), aSentinel()];
    let call = 0;
    const request = stubWakeLock(() =>
      Promise.resolve(sentinels[call++] as unknown as WakeLockSentinel),
    );
    expect(browserWakeLock.isSupported()).toBe(true);

    const release = browserWakeLock.keepAwake();
    await flush();
    expect(request).toHaveBeenCalledWith('screen');

    // Przeglądarka zwalnia blokadę w tle; po powrocie prosimy o nową.
    if (sentinels[0]) sentinels[0].released = true;
    setVisibility('visible');
    await flush();
    expect(request).toHaveBeenCalledTimes(2);

    release();
    expect(sentinels[1]?.release).toHaveBeenCalled();
    setVisibility('visible');
    await flush();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('odmowa przeglądarki nie jest błędem', async () => {
    stubWakeLock(() => Promise.reject(new DOMException('odmowa', 'NotAllowedError')));
    const release = browserWakeLock.keepAwake();
    await flush();
    release();
  });
});

describe('browserTextSharer', () => {
  const stub = (name: 'share' | 'clipboard', value: unknown) => {
    Object.defineProperty(navigator, name, { value, configurable: true });
  };
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share');
    Reflect.deleteProperty(navigator, 'clipboard');
  });
  const content = { title: 'Zakupy', text: 'Mleko' };

  it('Web Share: arkusz udostępniania z tytułem i tekstem', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    stub('share', share);
    expect(await browserTextSharer.share(content)).toBe('shared');
    expect(share).toHaveBeenCalledWith(content);
  });

  it('zamknięcie arkusza → cancelled, bez kopiowania', async () => {
    const writeText = vi.fn();
    stub('share', vi.fn().mockRejectedValue(new DOMException('x', 'AbortError')));
    stub('clipboard', { writeText });
    expect(await browserTextSharer.share(content)).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('bez Web Share albo przy odmowie → schowek', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stub('clipboard', { writeText });
    expect(await browserTextSharer.share(content)).toBe('copied');
    stub('share', vi.fn().mockRejectedValue(new DOMException('x', 'NotAllowedError')));
    expect(await browserTextSharer.share(content)).toBe('copied');
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(writeText).toHaveBeenCalledWith('Mleko');
  });
});
