import type { ExerciseTarget, MovementPattern, Muscle } from '../../domain/model';

/** Od góry do dołu; ta sama kolejność w filtrach i sekcjach. */
export const MUSCLE_LABELS: Readonly<Record<Muscle, string>> = {
  chest: 'Klatka',
  back: 'Plecy',
  shoulders: 'Barki',
  biceps: 'Biceps',
  triceps: 'Triceps',
  core: 'Brzuch',
  quads: 'Czworogłowe',
  hamstrings: 'Dwugłowe uda',
  glutes: 'Pośladki',
  calves: 'Łydki',
};

export const PATTERN_LABELS: Readonly<Record<MovementPattern, string>> = {
  horizontal_push: 'Wyciskanie w przód (np. ławka)',
  vertical_push: 'Wyciskanie nad głowę',
  horizontal_pull: 'Wiosłowanie',
  vertical_pull: 'Ściąganie z góry i podciąganie',
  shoulder_raise: 'Wznosy bokiem i w przód',
  rear_delt: 'Tył barku (np. face pull)',
  shoulder_rotation: 'Rotacje barku',
  elbow_flexion: 'Uginanie ramion',
  elbow_extension: 'Prostowanie ramion',
  squat: 'Przysiad i suwnica',
  hinge: 'Martwy ciąg',
  lunge: 'Wykroki',
  hip_extension: 'Unoszenie bioder (hip thrust)',
  knee_extension: 'Prostowanie nóg',
  knee_flexion: 'Uginanie nóg',
  calf_raise: 'Wspięcia na palce',
  core: 'Brzuch',
  other: 'Inny ruch',
};

/** „3 × 8–12”, a przy stałej liczbie powtórzeń „5 × 5”. */
export const targetText = (target: ExerciseTarget): string =>
  `${String(target.sets)} × ${repRangeText(target)}`;

/** „8–12” albo „5”. */
export const repRangeText = ({ repMin, repMax }: ExerciseTarget): string =>
  repMin === repMax ? String(repMin) : `${String(repMin)}–${String(repMax)}`;
