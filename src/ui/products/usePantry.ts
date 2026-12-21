import { useLiveQuery } from 'dexie-react-hooks';
import { pantryEntries, type PantryEntry } from '../../domain/pantry';
import { useServices } from '../services/services-context';

/** Aktywne produkty ze stanem spiżarni (US-4.1); `undefined` = jeszcze wczytuję. */
export function usePantry(): PantryEntry[] | undefined {
  const { products, pantryStock } = useServices();
  return useLiveQuery(
    async () => pantryEntries(await products.list(), await pantryStock.list()),
    [products, pantryStock],
  );
}
