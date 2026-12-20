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
  readonly importVersion: string;
}

export type SettingKey = keyof Settings;
