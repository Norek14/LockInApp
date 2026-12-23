import type { Id } from '../../domain/model';
import * as nav from '../navigation/back-state';

export const EXERCISES_PATH = '/silownia/cwiczenia';
export const NEW_EXERCISE_PATH = `${EXERCISES_PATH}/nowe`;
export const exercisePath = (id: Id) => `${EXERCISES_PATH}/${encodeURIComponent(id)}`;

export const editExercisePath = (id: Id) => `${exercisePath(id)}/edycja`;

export const WORKOUT_PATH = '/silownia/trening';
export const WORKOUT_HISTORY_PATH = `${WORKOUT_PATH}/historia`;
export const pastWorkoutPath = (id: Id) => `${WORKOUT_HISTORY_PATH}/${encodeURIComponent(id)}`;

export const NEW_ACTIVITY_PATH = `${WORKOUT_PATH}/aktywnosc/nowa`;
export const activityPath = (id: Id) => `${WORKOUT_PATH}/aktywnosc/${encodeURIComponent(id)}`;

export const TRAINING_PLAN_PATH = '/silownia/plan';
export const BALANCE_PATH = `${TRAINING_PLAN_PATH}/bilans`;
export const NEW_TEMPLATE_PATH = `${TRAINING_PLAN_PATH}/nowy`;
export const templatePath = (id: Id) => `${TRAINING_PLAN_PATH}/${encodeURIComponent(id)}`;

/** Powrót do katalogu z zachowanym wyszukiwaniem i partią. */
export const backState = (search: string) => nav.backState(EXERCISES_PATH, search);
export const readBack = (state: unknown) => nav.readBack(state, EXERCISES_PATH);

/** Trening otwarty z historii ćwiczenia wraca do ćwiczenia, a ono dalej do katalogu (`back`). */
export const fromExerciseState = (exerciseId: Id, back: string) => ({ back, exerciseId });
export const openedFromExercise = (state: unknown): Id | undefined =>
  typeof state === 'object' &&
  state !== null &&
  'exerciseId' in state &&
  typeof state.exerciseId === 'string'
    ? state.exerciseId
    : undefined;
