import type { Id } from '../../domain/model';
import * as nav from '../navigation/back-state';

export const RECIPES_PATH = '/przepisy';
export const PLAN_PATH = '/plan';
export const recipePath = (id: Id) => `${RECIPES_PATH}/${encodeURIComponent(id)}`;
export const NEW_RECIPE_PATH = `${RECIPES_PATH}/nowy`;
export const editRecipePath = (id: Id) => `${recipePath(id)}/edycja`;

/** Powrót do listy przepisów z zachowanymi filtrami i sortowaniem. */
export const backState = (search: string) => nav.backState(RECIPES_PATH, search);
/** Szczegóły przepisu otwierane są też z planu tygodnia — wtedy wracamy do planu. */
export const readBack = (state: unknown) => nav.readBack(state, RECIPES_PATH, PLAN_PATH);
