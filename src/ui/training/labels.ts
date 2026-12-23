import type { SetValues } from '../../application/training/workout';
import type { ActivityKind, ExerciseTarget, MovementPattern, Muscle } from '../../domain/model';
import { plural } from '../../domain/shared/plural';
import { formatWeight } from '../../domain/weight';

/** Skok ciężaru, gdy ćwiczenia nie ma już w katalogu. */
export const DEFAULT_WEIGHT_STEP = 2500;
export const UNKNOWN_EXERCISE = 'Nieznane ćwiczenie';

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

export const ACTIVITY_LABELS: Readonly<Record<ActivityKind, string>> = {
  basketball: 'Koszykówka',
  bike: 'Rower',
  airbike: 'Airbike',
  treadmill: 'Bieżnia',
  other: 'Inna aktywność',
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

export const setText = (s: SetValues) => `${formatWeight(s.weight)} × ${String(s.reps)}`;

/** „30 kg × 12 · 50 kg × 12, 10, 9” — kolejne serie z tym samym ciężarem razem. */
export function setsByWeightText(sets: readonly SetValues[]): string {
  const groups: { weight: number; reps: number[] }[] = [];
  for (const { weight, reps } of sets) {
    const current = groups.at(-1);
    if (current?.weight === weight) current.reps.push(reps);
    else groups.push({ weight, reps: [reps] });
  }
  return groups.map((g) => `${formatWeight(g.weight)} × ${g.reps.join(', ')}`).join(' · ');
}

export const setsText = (n: number) => `${String(n)} ${plural(n, 'seria', 'serie', 'serii')}`;
