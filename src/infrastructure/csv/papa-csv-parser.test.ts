import { describe, expect, it } from 'vitest';
import { papaCsvParser } from './papa-csv-parser';

const parse = (text: string) => papaCsvParser.parse(text);

describe('papaCsvParser', () => {
  it('czyta nagłówek i rekordy z numerami linii', () => {
    const table = parse('slug,name\nskyr,Skyr\nmleko-2,Mleko 2%\n');
    expect(table.header).toEqual(['slug', 'name']);
    expect(table.records).toEqual([
      { line: 2, cells: ['skyr', 'Skyr'] },
      { line: 3, cells: ['mleko-2', 'Mleko 2%'] },
    ]);
    expect(table.errors).toEqual([]);
  });

  it('obsługuje BOM i CRLF', () => {
    const table = parse('\uFEFFslug,name\r\nskyr,Skyr\r\n');
    expect(table.header).toEqual(['slug', 'name']);
    expect(table.records).toEqual([{ line: 2, cells: ['skyr', 'Skyr'] }]);
  });

  it('pola w cudzysłowie: przecinek, "" i wiele linii; numer linii początku rekordu', () => {
    const table = parse(
      'slug,instructions\r\na,"Krok 1, potem ""krok 2""\r\nKrok 3"\r\nb,proste\r\n',
    );
    expect(table.records).toEqual([
      { line: 2, cells: ['a', 'Krok 1, potem "krok 2"\r\nKrok 3'] },
      { line: 4, cells: ['b', 'proste'] },
    ]);
  });

  it('pomija puste wiersze, ale zachowuje numerację linii', () => {
    const table = parse('slug\n\na\n  \n,\nb');
    expect(table.records).toEqual([
      { line: 3, cells: ['a'] },
      { line: 6, cells: ['b'] },
    ]);
  });

  it('pusty plik daje pustą tabelę', () => {
    expect(parse('')).toEqual({ header: [], records: [], errors: [] });
  });

  it('raportuje niezamknięty cudzysłów z numerem linii', () => {
    const table = parse('slug,name\nok,Ok\nzly,"bez końca\n');
    expect(table.errors).toEqual([{ line: 3, message: 'niezamknięty cudzysłów' }]);
  });
});
