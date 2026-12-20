/**
 * Stan nawigacji z listy do ekranu podrzędnego: dokąd wrócić (lista z zachowanymi filtrami
 * w adresie). Przyjmujemy tylko powrót do tej samej listy.
 */
export interface BackState {
  readonly back: string;
}

export const backState = (listPath: string, search: string): BackState => ({
  back: listPath + search,
});

/** Ścieżka powrotu ze stanu, o ile prowadzi do jednej z dozwolonych list (pierwsza = domyślna). */
export function readBack(
  state: unknown,
  listPath: string,
  ...otherPaths: readonly string[]
): string {
  if (
    typeof state === 'object' &&
    state !== null &&
    'back' in state &&
    typeof state.back === 'string'
  ) {
    const back = state.back;
    if ([listPath, ...otherPaths].some((path) => back === path || back.startsWith(`${path}?`))) {
      return back;
    }
  }
  return listPath;
}
