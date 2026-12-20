import { useLiveQuery } from 'dexie-react-hooks';
import type { Product } from '../../domain/model';
import { useServices } from '../services/services-context';

/**
 * Aktywne produkty, odświeżane automatycznie po każdej zmianie w bazie (Dexie liveQuery).
 * `undefined` = jeszcze wczytuję.
 */
export function useProducts(): Product[] | undefined {
  const { products } = useServices();
  return useLiveQuery(() => products.list(), [products]);
}
