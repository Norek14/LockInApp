/** Klucz wyszukiwania: małe litery, bez polskich i innych znaków diakrytycznych, pojedyncze spacje. */
export function searchKey(text: string): string {
  return text
    .toLocaleLowerCase('pl')
    .replace(/ł/g, 'l') // „ł” nie rozkłada się w NFD
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Każde słowo zapytania musi wystąpić w tekście (kolejność dowolna). Puste zapytanie pasuje do wszystkiego. */
export function matchesQuery(text: string, query: string): boolean {
  const haystack = searchKey(text);
  return searchKey(query)
    .split(' ')
    .every((word) => haystack.includes(word));
}
