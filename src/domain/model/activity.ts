import type { Id, IsoDate } from './common';

export const ACTIVITY_KINDS = ['basketball', 'bike', 'airbike', 'treadmill', 'other'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** Koszykówka albo tlen — ruch poza treningiem siłowym (US-10.13). */
export interface Activity {
  readonly id: Id;
  readonly kind: ActivityKind;
  readonly date: IsoDate;
  /** Czas trwania (int, > 0). */
  readonly minutes: number;
  readonly note?: string;
}
