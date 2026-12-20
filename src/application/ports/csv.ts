export interface CsvRecord {
  /** Numer linii w pliku, w której zaczyna się rekord (nagłówek = 1). */
  readonly line: number;
  readonly cells: readonly string[];
}

export interface CsvTable {
  /** Pusty, gdy plik nie ma żadnej treści. */
  readonly header: readonly string[];
  /** Bez nagłówka i bez pustych wierszy; komórki nieprzycięte. */
  readonly records: readonly CsvRecord[];
  readonly errors: readonly { readonly line: number; readonly message: string }[];
}

/** RFC 4180, separator przecinek, UTF-8 z BOM lub bez, LF lub CRLF. */
export interface CsvParser {
  parse(text: string): CsvTable;
}
