import type { Id, Timestamp } from './common';

export const MUSCLES = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'core',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
] as const;
export type Muscle = (typeof MUSCLES)[number];

/** Wzorzec ruchu — ćwiczenia o tym samym wzorcu mogą się zastępować (US-10.6). */
export const MOVEMENT_PATTERNS = [
  'horizontal_push',
  'vertical_push',
  'horizontal_pull',
  'vertical_pull',
  'shoulder_raise',
  'rear_delt',
  'shoulder_rotation',
  'elbow_flexion',
  'elbow_extension',
  'squat',
  'hinge',
  'lunge',
  'hip_extension',
  'knee_extension',
  'knee_flexion',
  'calf_raise',
  'core',
  'other',
] as const;
export type MovementPattern = (typeof MOVEMENT_PATTERNS)[number];

/** Ćwiczenie lub maszyna z katalogu (US-10.3). */
export interface Exercise {
  readonly id: Id;
  readonly slug: string;
  readonly name: string;
  readonly muscle: Muscle;
  readonly pattern: MovementPattern;
  /** Najmniejszy skok ciężaru w gramach (int, > 0). */
  readonly weightStep: number;
  /** Nie proponuj większego ciężaru, np. do zgody fizjoterapeuty (US-10.12). */
  readonly holdWeight?: true;
  /** Widoczna podczas treningu, np. o barku. */
  readonly note?: string;
  readonly archivedAt?: Timestamp;
}

/** Cel ćwiczenia, np. 3 × 8–12. */
export interface ExerciseTarget {
  readonly sets: number;
  readonly repMin: number;
  readonly repMax: number;
}

export interface TemplateExercise {
  readonly id: Id;
  readonly exerciseId: Id;
  readonly target: ExerciseTarget;
}

/** Stały trening z planu, np. „Dół A” (US-10.4); kolejność ćwiczeń = kolejność tablicy. */
export interface WorkoutTemplate {
  readonly id: Id;
  readonly name: string;
  /** Kolejność w planie (int, od 0). */
  readonly position: number;
  readonly exercises: readonly TemplateExercise[];
  readonly archivedAt?: Timestamp;
}

/** Ćwiczenie w treningu — migawka szablonu, więc zmiana planu nie rusza zapisanych treningów. */
export interface WorkoutEntry {
  readonly id: Id;
  /** Ćwiczenie faktycznie wykonywane. */
  readonly exerciseId: Id;
  /** Ćwiczenie z planu, gdy zamieniono je na alternatywę. */
  readonly replacesExerciseId?: Id;
  /** Brak = ćwiczenie dodane poza planem. */
  readonly target?: ExerciseTarget;
}

export interface Workout {
  readonly id: Id;
  readonly templateId?: Id;
  /** Nazwa szablonu z chwili rozpoczęcia. */
  readonly name: string;
  readonly startedAt: Timestamp;
  /** Brak = trening w toku (najwyżej jeden). */
  readonly finishedAt?: Timestamp;
  readonly entries: readonly WorkoutEntry[];
}

export interface WorkoutSet {
  readonly id: Id;
  readonly workoutId: Id;
  readonly entryId: Id;
  readonly exerciseId: Id;
  /** Gramy (int, >= 0); hantle = ciężar jednego, 0 = masa własnego ciała. */
  readonly weight: number;
  readonly reps: number;
  readonly createdAt: Timestamp;
}
