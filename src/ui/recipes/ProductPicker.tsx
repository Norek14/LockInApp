import { Check, Plus, Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  EMPTY_PRODUCT_FORM,
  type ProductFormValues,
} from '../../application/products/product-form';
import { saveProduct } from '../../application/products/save-product';
import type { Id, Product } from '../../domain/model';
import { filterProducts } from '../../domain/product-search';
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
}

/**
 * Pełnoekranowy wybór składnika: wyszukiwarka po katalogu i „Dodaj nowy produkt”
 * bez wychodzenia z formularza przepisu (US-3.3).
 */
export function ProductPicker({ products, selected, onPick, onClose }: ProductPickerProps) {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const titleId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const services = useServices();
  const toast = useToast();

  useEffect(() => {
    searchRef.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-30 flex flex-col bg-neutral-50 dark:bg-neutral-950"
    >
      <header className="flex items-center gap-1 border-b border-neutral-200 px-4 pt-[env(safe-area-inset-top)] dark:border-neutral-800">
        <h2 id={titleId} className="flex-1 py-3 text-xl font-bold">
          {creating ? 'Nowy produkt' : 'Dodaj składnik'}
        </h2>
        <button
          type="button"
          aria-label="Zamknij"
          onClick={
            creating
              ? () => {
                  setCreating(false);
                }
              : onClose
          }
          className="-mr-2 flex size-11 items-center justify-center text-neutral-600 dark:text-neutral-400"
        >
          <X aria-hidden="true" className="size-6" />
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {creating ? (
          <ProductForm
            defaultValues={{ ...EMPTY_PRODUCT_FORM, name: query.trim() }}
            onSubmit={createProduct}
          />
        ) : (
          <>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-neutral-400"
              />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                }}
                placeholder="Szukaj produktu"
                aria-label="Szukaj produktu"
                enterKeyHint="search"
                autoComplete="off"
                className="min-h-11 w-full rounded-xl border border-neutral-300 bg-white py-2 pr-3 pl-10 text-base [&::-webkit-search-cancel-button]:appearance-none dark:border-neutral-700 dark:bg-neutral-900"
              />
            </div>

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
                            <Check aria-hidden="true" className="size-4" />W przepisie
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
      </div>
    </div>
  );
}
