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

export interface FileToSave {
  readonly name: string;
  readonly mimeType: string;
  readonly content: string;
}

/** `cancelled` = użytkownik zamknął arkusz udostępniania bez zapisu. */
export type SaveFileOutcome = 'saved' | 'cancelled';

/** Zapis pliku na urządzeniu: arkusz udostępniania (np. „Zachowaj w Plikach”) albo pobranie. */
export interface FileSaver {
  save(file: FileToSave): Promise<SaveFileOutcome>;
}

/** `copied` = brak arkusza udostępniania, tekst trafił do schowka. */
export type ShareTextOutcome = 'shared' | 'copied' | 'cancelled';

/** Udostępnienie tekstu: systemowy arkusz (Wiadomości, notatki…) albo schowek. */
export interface TextSharer {
  share(content: { readonly title: string; readonly text: string }): Promise<ShareTextOutcome>;
}
