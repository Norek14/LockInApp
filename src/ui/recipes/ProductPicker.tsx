import { Check, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  EMPTY_PRODUCT_FORM,
  type ProductFormValues,
} from '../../application/products/product-form';
import { saveProduct } from '../../application/products/save-product';
import type { Id, Product } from '../../domain/model';
import { filterProducts } from '../../domain/product-search';
import { FullScreenDialog } from '../components/FullScreenDialog';
import { SearchField } from '../components/SearchField';
import { ProductForm } from '../products/ProductForm';
import { formatNumber } from './labels';
import { formatMacros, UNIT_LABELS } from '../products/labels';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';

interface ProductPickerProps {
  /** Aktywne produkty katalogu. */
  readonly products: readonly Product[];
  /** Produkty już dodane do przepisu (oznaczone na liście). */
  readonly selected: ReadonlySet<Id>;
  readonly onPick: (product: Product) => void;
  readonly onClose: () => void;
  /** Tytuł okna (domyślnie dla przepisu). */
  readonly title?: string;
  /** Etykieta przy produktach z `selected`. */
  readonly selectedLabel?: string;
}

/**
 * Pełnoekranowy wybór produktu: wyszukiwarka po katalogu i „Dodaj nowy produkt”
 * bez wychodzenia z formularza przepisu (US-3.3) albo listy zakupów (US-7.3).
 */
export function ProductPicker({
  products,
  selected,
  onPick,
  onClose,
  title = 'Dodaj składnik',
  selectedLabel = 'W przepisie',
}: ProductPickerProps) {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const services = useServices();
  const toast = useToast();

  const visible = useMemo(() => filterProducts(products, { query }), [products, query]);

  const createProduct = async (values: ProductFormValues) => {
    const result = await saveProduct(services, { values });
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    toast.show(`Dodano produkt „${result.value.name}”`, 'success');
    onPick(result.value);
  };

  return (
    <FullScreenDialog
      title={creating ? 'Nowy produkt' : title}
      onClose={
        creating
          ? () => {
              setCreating(false);
            }
          : onClose
      }
    >
      {creating ? (
        <ProductForm
          defaultValues={{ ...EMPTY_PRODUCT_FORM, name: query.trim() }}
          onSubmit={createProduct}
        />
      ) : (
        <>
          <SearchField value={query} onChange={setQuery} label="Szukaj produktu" autoFocus />

          <button
            type="button"
            onClick={() => {
              setCreating(true);
            }}
            className="flex min-h-11 items-center gap-2 self-start font-semibold text-emerald-700 dark:text-emerald-400"
          >
            <Plus aria-hidden="true" className="size-5" />
            Dodaj nowy produkt
          </button>

          {visible.length === 0 ? (
            <p className="py-6 text-center text-neutral-600 dark:text-neutral-400">
              Brak produktów pasujących do wyszukiwania.
            </p>
          ) : (
            <ul
              aria-label="Produkty do wyboru"
              className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
            >
              {visible.map((product) => {
                const added = selected.has(product.id);
                return (
                  <li key={product.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onPick(product);
                      }}
                      className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left active:bg-neutral-100 dark:active:bg-neutral-800"
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="font-medium">{product.name}</span>
                        <span className="text-sm text-neutral-500 tabular-nums">
                          {formatMacros(product)} / 100 {product.baseUnit === 'ml' ? 'ml' : 'g'}
                          {product.baseUnit === 'szt' &&
                            product.gramsPerPiece !== undefined &&
                            ` · 1 ${UNIT_LABELS.szt} = ${formatNumber(product.gramsPerPiece)} g`}
                        </span>
                      </span>
                      {added && (
                        <span className="flex shrink-0 items-center gap-1 text-sm text-emerald-700 dark:text-emerald-400">
                          <Check aria-hidden="true" className="size-4" />
                          {selectedLabel}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </FullScreenDialog>
  );
}
