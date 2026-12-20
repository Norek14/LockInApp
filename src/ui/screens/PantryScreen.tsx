import { Plus } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { Screen } from '../components/Screen';
import { backState, NEW_PRODUCT_PATH } from '../products/paths';
import { ProductList } from '../products/ProductList';
import { useProducts } from '../products/useProducts';

export function PantryScreen() {
  const products = useProducts();
  const { search } = useLocation();
  return (
    <Screen
      title="Spiżarnia"
      action={
        <Link
          to={NEW_PRODUCT_PATH}
          state={backState(search)}
          aria-label="Dodaj produkt"
          className="-mr-2 flex size-11 items-center justify-center text-emerald-700 dark:text-emerald-400"
        >
          <Plus aria-hidden="true" className="size-7" />
        </Link>
      }
    >
      {products === undefined ? (
        <p role="status" className="py-8 text-center text-neutral-500">
          Wczytuję produkty…
        </p>
      ) : (
        <ProductList products={products} />
      )}
    </Screen>
  );
}
