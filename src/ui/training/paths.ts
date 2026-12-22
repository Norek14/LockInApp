import type { Id } from '../../domain/model';
import * as nav from '../navigation/back-state';

export const EXERCISES_PATH = '/silownia/cwiczenia';
export const NEW_EXERCISE_PATH = `${EXERCISES_PATH}/nowe`;
export const exercisePath = (id: Id) => `${EXERCISES_PATH}/${encodeURIComponent(id)}`;

/** Powrót do katalogu z zachowanym wyszukiwaniem i partią. */
export const backState = (search: string) => nav.backState(EXERCISES_PATH, search);
export const readBack = (state: unknown) => nav.readBack(state, EXERCISES_PATH);
