import type { Id } from '../../domain/model';

export const PANTRY_PATH = '/spizarnia';
export const NEW_PRODUCT_PATH = `${PANTRY_PATH}/produkt/nowy`;
export const productPath = (id: Id) => `${PANTRY_PATH}/produkt/${encodeURIComponent(id)}`;

/** Stan nawigacji do formularza: dokąd wrócić (lista z zachowanym wyszukiwaniem i działem). */
export interface ProductFormState {
  readonly back: string;
}

export const backState = (search: string): ProductFormState => ({ back: PANTRY_PATH + search });

/** Ścieżka powrotu ze stanu nawigacji; tylko do Spiżarni, inaczej domyślna lista. */
export function readBack(state: unknown): string {
  if (
    typeof state === 'object' &&
    state !== null &&
    'back' in state &&
    typeof state.back === 'string' &&
    (state.back === PANTRY_PATH || state.back.startsWith(`${PANTRY_PATH}?`))
  ) {
    return state.back;
  }
  return PANTRY_PATH;
}
