/**
 * Polska odmiana po liczebniku: 1 porcja, 2–4 porcje (także 22–24…), 5–21 porcji (także 12–14).
 */
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const lastDigit = n % 10;
  const lastTwo = n % 100;
  return lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}

/** „4 porcje”, „1 porcja”, „12 porcji”. */
export const portionsText = (n: number): string =>
  `${String(n)} ${plural(n, 'porcja', 'porcje', 'porcji')}`;

/** Biernik („zjadłem …”): „1 porcję”, „4 porcje”, „12 porcji”. */
export const portionsAccusative = (n: number): string =>
  `${String(n)} ${plural(n, 'porcję', 'porcje', 'porcji')}`;
