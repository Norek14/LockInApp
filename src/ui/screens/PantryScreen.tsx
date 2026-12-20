import { Screen } from '../components/Screen';
import { ProductList } from '../products/ProductList';
import { useProducts } from '../products/useProducts';

export function PantryScreen() {
  const products = useProducts();
  return (
    <Screen title="Spiżarnia">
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
