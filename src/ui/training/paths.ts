import type { Id } from '../../domain/model';
import * as nav from '../navigation/back-state';

export const EXERCISES_PATH = '/silownia/cwiczenia';
export const NEW_EXERCISE_PATH = `${EXERCISES_PATH}/nowe`;
export const exercisePath = (id: Id) => `${EXERCISES_PATH}/${encodeURIComponent(id)}`;

export const TRAINING_PLAN_PATH = '/silownia/plan';
export const NEW_TEMPLATE_PATH = `${TRAINING_PLAN_PATH}/nowy`;
export const templatePath = (id: Id) => `${TRAINING_PLAN_PATH}/${encodeURIComponent(id)}`;

/** Powrót do katalogu z zachowanym wyszukiwaniem i partią. */
export const backState = (search: string) => nav.backState(EXERCISES_PATH, search);
export const readBack = (state: unknown) => nav.readBack(state, EXERCISES_PATH);
