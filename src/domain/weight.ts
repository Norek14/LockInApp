const KILOGRAMS = /^\d+([.,]\d{1,2})?$/;

/** „22,5” (kg z klawiatury) → 22 500 g; `undefined`, gdy to nie jest poprawna liczba. */
export function parseKilograms(text: string): number | undefined {
  const trimmed = text.trim();
  return KILOGRAMS.test(trimmed) ? Math.round(Number(trimmed.replace(',', '.')) * 1000) : undefined;
}

/** 22 500 g → „22,5” — wartość pola formularza. */
export const kilogramsText = (grams: number): string => String(grams / 1000).replace('.', ',');

/** 22 500 g → „22,5 kg”. */
export const formatWeight = (grams: number): string => `${kilogramsText(grams)} kg`;
