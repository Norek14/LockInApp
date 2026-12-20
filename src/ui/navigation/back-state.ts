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

export function readBack(state: unknown, listPath: string): string {
  if (
    typeof state === 'object' &&
    state !== null &&
    'back' in state &&
    typeof state.back === 'string' &&
    (state.back === listPath || state.back.startsWith(`${listPath}?`))
  ) {
    return state.back;
  }
  return listPath;
}
