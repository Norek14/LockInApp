import type { Id, Timestamp } from '../../domain/model';

export interface IdGenerator {
  /** Nowy UUID v7. */
  next(): Id;
}

export interface Clock {
  now(): Timestamp;
}

/** `best-effort` = przeglądarka może usunąć dane (brak miejsca, długie nieużywanie). */
export type PersistenceState = 'persistent' | 'best-effort' | 'unsupported';

/** Trwałe przechowywanie danych (StorageManager). */
export interface StoragePersistence {
  status(): Promise<PersistenceState>;
  request(): Promise<PersistenceState>;
}

export interface AppEnvironment {
  /** Uruchomiona z ikony na ekranie początkowym (standalone), a nie w karcie przeglądarki. */
  isInstalledApp(): boolean;
}

/** Blokada wygaszania ekranu (Screen Wake Lock), np. podczas gotowania z przepisu. */
export interface ScreenWakeLock {
  isSupported(): boolean;
  /**
   * Trzyma ekran włączony (odnawia blokadę po powrocie do aplikacji) do wywołania zwróconej
   * funkcji. Bez wsparcia lub przy odmowie przeglądarki — nic nie robi.
   */
  keepAwake(): () => void;
}
