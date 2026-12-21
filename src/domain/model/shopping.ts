import type { Id, Timestamp } from './common';

/** Odhaczenie pozycji listy zakupów (sama lista jest liczona w locie). */
export interface ShoppingCheck {
  readonly id: Id;
  readonly weekPlanId: Id;
  readonly productId: Id;
  readonly packages: number;
  /** Liczbę opakowań ustawił użytkownik (US-7.3) — ma pierwszeństwo przed wyliczoną z planu. */
  readonly packagesEdited?: true;
  /** Pozycja dodana ręcznie, spoza planu (US-7.3). */
  readonly manual?: true;
  readonly checkedAt?: Timestamp;
}
