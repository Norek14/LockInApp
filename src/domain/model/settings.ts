import type { Timestamp } from './common';

export interface MacroTargets {
  readonly kcal: number;
  readonly protein: number;
  readonly carbs: number;
  readonly fat: number;
}

/** Typowana mapa ustawień: klucz → typ wartości. */
export interface Settings {
  readonly macroTargets: MacroTargets;
  /** Ile posiłków dziennie (porcji z planu) — do podpowiedzi o brakujących posiłkach. */
  readonly mealsPerDay: number;
  readonly lastBackupAt: Timestamp;
  /** Do kiedy baner „Zrób kopię zapasową” jest odłożony (US-8.3). */
  readonly backupReminderSnoozedUntil: Timestamp;
  /** Koniec ostatniej „Kontroli przed zakupami” (US-4.4). */
  readonly lastStockCheckAt: Timestamp;
  readonly importVersion: string;
}

export type SettingKey = keyof Settings;
