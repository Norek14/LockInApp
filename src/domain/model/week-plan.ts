import type { Id, IsoDate, Timestamp } from './common';

export interface WeekPlan {
  readonly id: Id;
  /** Poniedziałek tygodnia; jeden plan na tydzień. */
  readonly weekStart: IsoDate;
  readonly updatedAt: Timestamp;
}

export interface WeekPlanItem {
  readonly id: Id;
  readonly weekPlanId: Id;
  readonly recipeId: Id;
  readonly portions: number;
  /** Rośnie przy „ugotowałem”. */
  readonly portionsDone: number;
}
