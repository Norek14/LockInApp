// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserEnvironment, browserStoragePersistence } from './browser';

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
