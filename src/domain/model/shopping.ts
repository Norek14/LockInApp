import type { Id, Timestamp } from './common';

/** Odhaczenie pozycji listy zakupów (sama lista jest liczona w locie). */
export interface ShoppingCheck {
  readonly id: Id;
  readonly weekPlanId: Id;
  readonly productId: Id;
  readonly packages: number;
  readonly checkedAt?: Timestamp;
}
