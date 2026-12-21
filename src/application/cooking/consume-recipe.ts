import type { Id, StockMovement } from '../../domain/model';
import { checkConsumption, recipeConsumption } from '../../domain/pantry';
import type { AppServices } from '../services';
import { postStockChanges, type StockChange } from '../pantry/stock-ledger';

export type ConsumeServices = Pick<
  AppServices,
  'recipes' | 'products' | 'pantryStock' | 'stockMovements' | 'ids' | 'clock'
>;

export interface ConsumeCommand {
  readonly recipeId: Id;
  readonly portions: number;
  readonly reason: 'COOK' | 'EAT';
  /** Pozycja planu (COOK) albo przepis (EAT). */
  readonly refId: Id;
}

/**
 * Zdejmuje składniki `portions` porcji ze spiżarni jednym batchem (wspólne dla COOK i EAT).
 * Produkty „zawsze w domu” są pomijane. Gdy stanu brakuje, zużycie jest pełne, a stan
 * przycinamy do 0 ruchem ADJUST w tym samym batchu (lodówka nie ma ujemnych jajek).
 * Wołać wewnątrz `unitOfWork.run`.
 */
export async function consumeRecipe(
  services: ConsumeServices,
  { recipeId, portions, reason, refId }: ConsumeCommand,
): Promise<StockMovement[]> {
  const [ingredients, products, stocks] = await Promise.all([
    services.recipes.getIngredients(recipeId),
    services.products.list({ includeArchived: true }),
    services.pantryStock.list(),
  ]);
  const lines = checkConsumption(recipeConsumption(ingredients, products, portions), stocks);
  const changes = lines.flatMap((line): StockChange[] => [
    { productId: line.productId, delta: -line.quantity, reason, refId },
    ...(line.missing > 0
      ? [{ productId: line.productId, delta: line.missing, reason: 'ADJUST' as const, refId }]
      : []),
  ]);
  return postStockChanges(services, changes);
}
