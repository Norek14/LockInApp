import type { Id, StockMovement, StockMovementReason, Timestamp } from '../../domain/model';
import type { AppServices } from '../services';

export interface StockHistoryEntry {
  readonly id: Id;
  readonly createdAt: Timestamp;
  readonly reason: StockMovementReason;
  /** Zmiana w jednostce bazowej (int, może być ujemna). */
  readonly delta: number;
  /** Ruch odwrotny: cofnięcie wcześniejszego ruchu tej samej operacji. */
  readonly undo: boolean;
  /** Korekta dopisana automatycznie, gdy zużycie przekroczyło stan (stan nie spada poniżej 0). */
  readonly clip: boolean;
  /** Przepis, z którego wynika ruch (gotowanie, zjedzenie i ich wyrównania). */
  readonly recipeName?: string;
  /** Stan po operacji; tylko przy jej ostatnim ruchu, bo w środku operacji bywa ujemny. */
  readonly balance?: number;
}

type HistoryServices = Pick<AppServices, 'stockMovements' | 'weekPlans' | 'recipes'>;

/** Ruchy produktu od najnowszego, z przepisem i stanem po operacji (US-4.5). */
export async function productHistory(
  services: HistoryServices,
  productId: Id,
): Promise<StockHistoryEntry[]> {
  const movements = await services.stockMovements.listByProduct(productId);
  const recipeNames = await recipeNamesByRef(services, movements);

  /** Saldo ruchów operacji — ruch o przeciwnym znaku do salda jest cofnięciem. */
  const net = new Map<string, number>();
  let balance = 0;
  const entries = movements.map((m, index): StockHistoryEntry => {
    balance += m.delta;
    const key = `${m.batchId}|${m.reason}|${m.refId ?? ''}`;
    const before = net.get(key) ?? 0;
    net.set(key, before + m.delta);
    const next = movements[index + 1];
    const endsOperation = next?.batchId !== m.batchId || next.createdAt !== m.createdAt;
    const recipeName = m.refId === undefined ? undefined : recipeNames.get(m.refId);
    return {
      id: m.id,
      createdAt: m.createdAt,
      reason: m.reason,
      delta: m.delta,
      undo: before !== 0 && Math.sign(before) !== Math.sign(m.delta),
      clip: m.reason === 'ADJUST' && m.refId !== undefined,
      ...(recipeName !== undefined && { recipeName }),
      ...(endsOperation && { balance }),
    };
  });
  return entries.reverse();
}

/** `refId` to pozycja planu (gotowanie) albo przepis (zjedzenie); inne odwołania pomijamy. */
async function recipeNamesByRef(
  { weekPlans, recipes }: HistoryServices,
  movements: readonly StockMovement[],
): Promise<Map<Id, string>> {
  const refs = new Set(
    movements.flatMap((m) => (m.refId === undefined || m.reason === 'PURCHASE' ? [] : [m.refId])),
  );
  const names = new Map<Id, string>();
  await Promise.all(
    [...refs].map(async (ref) => {
      const item = await weekPlans.getItem(ref);
      const recipe = await recipes.getById(item?.recipeId ?? ref);
      if (recipe) names.set(ref, recipe.name);
    }),
  );
  return names;
}
