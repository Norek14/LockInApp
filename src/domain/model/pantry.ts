import type { Id, Timestamp } from './common';

/** Zmaterializowany stan produktu; zawsze równy sumie `delta` jego ruchów. */
export interface PantryStock {
  readonly productId: Id;
  /** Ilość w jednostce bazowej (int, >= 0). */
  readonly quantity: number;
  /** „Kończy się” — dla produktów `isStaple`. */
  readonly lowFlag: boolean;
  readonly updatedAt: Timestamp;
}

export type StockMovementReason = 'PURCHASE' | 'COOK' | 'EAT' | 'ADJUST' | 'IMPORT';

/** Wpis księgi ruchów — tylko dopisywany, nigdy edytowany ani usuwany. */
export interface StockMovement {
  readonly id: Id;
  readonly productId: Id;
  /** Zmiana stanu w jednostce bazowej (int, może być ujemna). */
  readonly delta: number;
  readonly reason: StockMovementReason;
  /** Np. id przepisu lub pozycji planu, z której wynika ruch. */
  readonly refId?: Id;
  /** Grupuje ruchy jednej operacji; cofnięcie = ruchy odwrotne w tym samym batchu. */
  readonly batchId: Id;
  readonly createdAt: Timestamp;
}
