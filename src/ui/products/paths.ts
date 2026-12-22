import type { Id } from '../../domain/model';
import * as nav from '../navigation/back-state';

export const PANTRY_PATH = '/spizarnia';
export const NEW_PRODUCT_PATH = `${PANTRY_PATH}/produkt/nowy`;
export const productPath = (id: Id) => `${PANTRY_PATH}/produkt/${encodeURIComponent(id)}`;
export const productHistoryPath = (id: Id) => `${productPath(id)}/historia`;

/** Powrót do listy produktów z zachowanym wyszukiwaniem i działem. */
export const backState = (search: string) => nav.backState(PANTRY_PATH, search);
export const readBack = (state: unknown) => nav.readBack(state, PANTRY_PATH);

/** Historia otwarta z edycji produktu wraca do edycji, a ta dalej do listy (`back`). */
export const fromFormState = (back: string) => ({ back, from: 'form' });
export const openedFromForm = (state: unknown): boolean =>
  typeof state === 'object' && state !== null && 'from' in state && state.from === 'form';
