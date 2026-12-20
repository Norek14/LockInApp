import { ChevronRight, PackageOpen, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { PRODUCT_CATEGORIES, type Product, type ProductCategory } from '../../domain/model';
import { filterProducts } from '../../domain/product-search';
import { CATEGORY_LABELS, formatMacros, UNIT_LABELS } from './labels';
import { backState, NEW_PRODUCT_PATH, productPath } from './paths';

const isCategory = (value: string | null): value is ProductCategory =>
  value !== null && (PRODUCT_CATEGORIES as readonly string[]).includes(value);

/** Kolejność chipów = kolejność alejek w sklepie (jak w CATEGORY_LABELS). */
const CHIP_ORDER = Object.keys(CATEGORY_LABELS) as ProductCategory[];

export function ProductList({ products }: { readonly products: readonly Product[] }) {
  // Stan w adresie: przetrwa przejście do szczegółów produktu i powrót.
  const [params, setParams] = useSearchParams();
  const { search } = useLocation();
  const query = params.get('q') ?? '';
  const categoryParam = params.get('dzial');
  const category = isCategory(categoryParam) ? categoryParam : undefined;

  const update = (key: 'q' | 'dzial', value: string | undefined) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  };

  const counts = useMemo(() => {
    const result = new Map<ProductCategory, number>();
    for (const p of products) result.set(p.category, (result.get(p.category) ?? 0) + 1);
    return result;
  }, [products]);
  const visible = useMemo(
    () => filterProducts(products, { query, ...(category && { category }) }),
    [products, query, category],
  );

  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-center">
        <PackageOpen aria-hidden="true" className="size-12 text-neutral-400" />
        <p className="font-semibold">Brak produktów</p>
        <p className="max-w-xs text-sm text-neutral-600 dark:text-neutral-400">
          Zaimportuj katalog z arkusza albo dodaj pierwszy produkt ręcznie.
        </p>
        <Link
          to="/wiecej/import"
          className="flex min-h-11 items-center rounded-xl bg-emerald-600 px-5 font-semibold text-white active:bg-emerald-700"
        >
          Import z arkusza
        </Link>
        <Link
          to={NEW_PRODUCT_PATH}
          state={backState(search)}
          className="flex min-h-11 items-center px-5 font-semibold text-emerald-700 dark:text-emerald-400"
        >
          Dodaj produkt
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-neutral-400"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            update('q', e.target.value);
          }}
          placeholder="Szukaj produktu"
          aria-label="Szukaj produktu"
          enterKeyHint="search"
          autoComplete="off"
          className="min-h-11 w-full rounded-xl border border-neutral-300 bg-white py-2 pr-11 pl-10 text-base [&::-webkit-search-cancel-button]:appearance-none dark:border-neutral-700 dark:bg-neutral-900"
        />
        {query !== '' && (
          <button
            type="button"
            aria-label="Wyczyść wyszukiwanie"
            onClick={() => {
              update('q', undefined);
            }}
            className="absolute top-0 right-0 flex size-11 items-center justify-center text-neutral-500"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        )}
      </div>

      <div
        role="group"
        aria-label="Dział"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]"
      >
        <Chip
          label="Wszystkie"
          count={products.length}
          active={category === undefined}
          onClick={() => {
            update('dzial', undefined);
          }}
        />
        {CHIP_ORDER.filter((c) => counts.has(c)).map((c) => (
          <Chip
            key={c}
            label={CATEGORY_LABELS[c]}
            count={counts.get(c) ?? 0}
            active={category === c}
            onClick={() => {
              update('dzial', category === c ? undefined : c);
            }}
          />
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="py-8 text-center text-neutral-600 dark:text-neutral-400">
          Brak produktów pasujących do wyszukiwania.
        </p>
      ) : (
        <ul
          aria-label="Produkty"
          className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
        >
          {visible.map((p) => (
            <li key={p.id}>
              <Link
                to={productPath(p.id)}
                state={backState(search)}
                className="flex min-h-14 items-center gap-2 px-4 py-2.5 active:bg-neutral-100 dark:active:bg-neutral-800"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">{p.name}</span>
                    {p.packageLabel !== undefined && (
                      <span className="shrink-0 text-xs text-neutral-500">{p.packageLabel}</span>
                    )}
                  </div>
                  <span className="text-sm text-neutral-600 tabular-nums dark:text-neutral-400">
                    {formatMacros(p)}{' '}
                    <span className="text-neutral-400">
                      / 100 {p.baseUnit === 'ml' ? 'ml' : 'g'}
                    </span>
                    {p.baseUnit === 'szt' && p.gramsPerPiece !== undefined && (
                      <span className="text-neutral-400">
                        {' '}
                        · 1 {UNIT_LABELS.szt} = {p.gramsPerPiece} g
                      </span>
                    )}
                  </span>
                </div>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutral-300" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="text-center text-xs text-neutral-500" aria-live="polite">
        {visible.length} z {products.length}
      </p>
    </div>
  );
}

function Chip({
  label,
  count,
  active,
  onClick,
}: {
  readonly label: string;
  readonly count: number;
  readonly active: boolean;
  readonly onClick: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  // Aktywny dział (np. z adresu) ma być widoczny, nawet gdy chip jest daleko na przewijanym pasku.
  useEffect(() => {
    const chip = ref.current;
    if (active && chip && 'scrollIntoView' in chip) {
      chip.scrollIntoView({ inline: 'center', block: 'nearest' });
    }
  }, [active]);
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium whitespace-nowrap ${
        active
          ? 'border-emerald-600 bg-emerald-600 text-white'
          : 'border-neutral-300 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'
      }`}
    >
      {label}
      <span className={active ? 'text-emerald-100' : 'text-neutral-400'}>{count}</span>
    </button>
  );
}
