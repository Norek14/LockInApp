import Papa from 'papaparse';
import type { CsvParser, CsvRecord, CsvTable } from '../../application/ports';

const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  MissingQuotes: 'niezamknięty cudzysłów',
  InvalidQuotes: 'niepoprawny cudzysłów w polu',
  TooFewFields: 'za mało pól w wierszu',
  TooManyFields: 'za dużo pól w wierszu',
};

export const papaCsvParser: CsvParser = {
  parse(input: string): CsvTable {
    const text = input.replace(/^\uFEFF/, '');
    const rows: CsvRecord[] = [];
    const errors: { line: number; message: string }[] = [];

    // Papa nie podaje numerów linii; liczymy je z pozycji kursora (pola mogą być wieloliniowe).
    let previousCursor = 0;
    let scanned = 0;
    let line = 1;
    const lineAt = (offset: number) => {
      for (; scanned < offset; scanned++) if (text[scanned] === '\n') line++;
      return line;
    };

    Papa.parse<string[]>(text, {
      delimiter: ',',
      quoteChar: '"',
      skipEmptyLines: false,
      step: ({ data, errors: rowErrors, meta }) => {
        let start = previousCursor;
        if (text[start] === '\r') start++;
        if (text[start] === '\n' && start > 0) start++;
        previousCursor = meta.cursor;
        const rowLine = lineAt(start);

        for (const error of rowErrors) {
          errors.push({ line: rowLine, message: ERROR_MESSAGES[error.code] ?? error.message });
        }
        if (data.every((cell) => cell.trim() === '')) return;
        rows.push({ line: rowLine, cells: data });
      },
    });

    const [header, ...records] = rows;
    return { header: header?.cells.map((h) => h.trim()) ?? [], records, errors };
  },
};
