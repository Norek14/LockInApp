import type { Id } from '../../domain/model';
import * as nav from '../navigation/back-state';

export const RECIPES_PATH = '/przepisy';
export const recipePath = (id: Id) => `${RECIPES_PATH}/${encodeURIComponent(id)}`;

/** Powrót do listy przepisów z zachowanymi filtrami i sortowaniem. */
export const backState = (search: string) => nav.backState(RECIPES_PATH, search);
export const readBack = (state: unknown) => nav.readBack(state, RECIPES_PATH);
