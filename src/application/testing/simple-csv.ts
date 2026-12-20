import type { CsvParser } from '../ports';

/** Parser CSV do testów warstwy application: bez cudzysłowów, puste wiersze pomijane. */
export const simpleCsvParser: CsvParser = {
  parse(text) {
    const lines = text
      .split(/\r?\n/)
      .map((cells, index) => ({ line: index + 1, cells: cells.split(',') }));
    const nonEmpty = lines.filter((l) => l.cells.some((c) => c.trim() !== ''));
    const [header, ...records] = nonEmpty;
    return { header: header?.cells.map((c) => c.trim()) ?? [], records, errors: [] };
  },
};

/** Buduje CSV z nagłówka i wierszy-obiektów (brak klucza = puste pole). */
export function csv(
  header: readonly string[],
  rows: readonly Record<string, string | number | boolean>[],
): string {
  return [
    header.join(','),
    ...rows.map((row) => header.map((h) => String(row[h] ?? '')).join(',')),
  ].join('\n');
}
