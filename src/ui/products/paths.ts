import type { Id } from '../../domain/model';
import * as nav from '../navigation/back-state';

export const PANTRY_PATH = '/spizarnia';
export const NEW_PRODUCT_PATH = `${PANTRY_PATH}/produkt/nowy`;
export const productPath = (id: Id) => `${PANTRY_PATH}/produkt/${encodeURIComponent(id)}`;

/** Powrót do listy produktów z zachowanym wyszukiwaniem i działem. */
export const backState = (search: string) => nav.backState(PANTRY_PATH, search);
export const readBack = (state: unknown) => nav.readBack(state, PANTRY_PATH);
