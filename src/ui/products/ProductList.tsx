import { Eye, EyeOff, PackageOpen, Pencil, Search, TriangleAlert, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { setLowFlag } from '../../application/pantry/set-low-flag';
import { PRODUCT_CATEGORIES, type ProductCategory } from '../../domain/model';
import { formatQuantity, type PantryEntry } from '../../domain/pantry';
import { filterProducts } from '../../domain/product-search';
import { Chip, ChipBar } from '../components/Chip';
import { CATEGORY_LABELS, formatMacros, UNIT_LABELS } from './labels';
import { backState, NEW_PRODUCT_PATH, productPath } from './paths';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { StockSheet } from './StockSheet';

const isCategory = (value: string | null): value is ProductCategory =>
  value !== null && (PRODUCT_CATEGORIES as readonly string[]).includes(value);

/** Kolejność chipów i sekcji = kolejność alejek w sklepie (jak w CATEGORY_LABELS). */
const CHIP_ORDER = Object.keys(CATEGORY_LABELS) as ProductCategory[];

type Param = 'q' | 'dzial' | 'puste';

/** Spiżarnia (US-4.1): produkty ze stanem w działach; puste ukryte, ale wyszukiwarka je znajdzie. */
export function ProductList({ entries }: { readonly entries: readonly PantryEntry[] }) {
  // Stan w adresie: przetrwa przejście do szczegółów produktu i powrót.
  const [params, setParams] = useSearchParams();
  const { search } = useLocation();
  const query = params.get('q') ?? '';
  const categoryParam = params.get('dzial');
  const category = isCategory(categoryParam) ? categoryParam : undefined;
  const showEmpty = params.get('puste') === '1';
  // Id zamiast wpisu: panel pokazuje świeży stan z live query.
  const [editingId, setEditingId] = useState<string>();
  const editing = entries.find((e) => e.product.id === editingId);
  const services = useServices();
  const toast = useToast();
  const toggleLow = async ({ product, low }: PantryEntry) => {
    const result = await setLowFlag(services, { productId: product.id, low: !low });
    if (!result.ok) toast.showError(result.error);
    else toast.show(`${product.name}: ${low ? 'jest w domu' : 'kończy się'}`, 'success');
  };

  const update = (key: Param, value: string | undefined) => {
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

  const emptyCount = useMemo(() => entries.filter((e) => e.empty).length, [entries]);
  // Szukanie obejmuje też puste — tak znajdziesz produkt, którego stan chcesz wpisać.
  const pool = useMemo(
    () => (showEmpty || query.trim() !== '' ? entries : entries.filter((e) => !e.empty)),
    [entries, showEmpty, query],
  );
  const counts = useMemo(() => {
    const result = new Map<ProductCategory, number>();
    for (const { product: p } of pool) result.set(p.category, (result.get(p.category) ?? 0) + 1);
    return result;
  }, [pool]);
  const groups = useMemo(() => {
    const byId = new Map(pool.map((e) => [e.product.id, e]));
    const visible = filterProducts(
      pool.map((e) => e.product),
      { query, ...(category && { category }) },
    ).flatMap((p) => byId.get(p.id) ?? []);
    return CHIP_ORDER.map((c) => ({
      category: c,
      entries: visible.filter((e) => e.product.category === c),
    })).filter((g) => g.entries.length > 0);
  }, [pool, query, category]);
  const visibleCount = groups.reduce((sum, g) => sum + g.entries.length, 0);

  if (entries.length === 0) {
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

      <ChipBar label="Dział">
        <Chip
          label="Wszystkie"
          count={pool.length}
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
      </ChipBar>

      {query.trim() === '' && emptyCount > 0 && (
        <button
          type="button"
          aria-pressed={showEmpty}
          onClick={() => {
            update('puste', showEmpty ? undefined : '1');
          }}
          className="flex min-h-11 items-center gap-2 self-start text-sm font-medium text-neutral-700 dark:text-neutral-300"
        >
          {showEmpty ? (
            <Eye aria-hidden="true" className="size-5 text-emerald-600" />
          ) : (
            <EyeOff aria-hidden="true" className="size-5 text-neutral-400" />
          )}
          Pokaż puste <span className="text-neutral-400">{emptyCount}</span>
        </button>
      )}

      {visibleCount === 0 ? (
        query.trim() !== '' ? (
          <p className="py-8 text-center text-neutral-600 dark:text-neutral-400">
            Brak produktów pasujących do wyszukiwania.
          </p>
        ) : (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <p className="font-semibold">Spiżarnia jest pusta</p>
            <p className="max-w-xs text-sm text-neutral-600 dark:text-neutral-400">
              Produkty bez stanu są ukryte — pokaż puste albo wyszukaj produkt.
            </p>
          </div>
        )
      ) : (
        <section aria-label="Produkty" className="flex flex-col gap-4">
          {groups.map((group) => (
            <div key={group.category}>
              <h2 className="mb-2 text-sm font-semibold tracking-wide text-neutral-500 uppercase">
                {CATEGORY_LABELS[group.category]}
              </h2>
              <ul
                aria-label={CATEGORY_LABELS[group.category]}
                className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
              >
                {group.entries.map((entry) => (
                  <PantryRow
                    key={entry.product.id}
                    entry={entry}
                    search={search}
                    onEditStock={() => {
                      setEditingId(entry.product.id);
                    }}
                    onToggleLow={() => {
                      void toggleLow(entry);
                    }}
                  />
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
      <p className="text-center text-xs text-neutral-500" aria-live="polite">
        {visibleCount} z {entries.length}
      </p>
      {editing && (
        <StockSheet
          key={editing.product.id}
          entry={editing}
          onClose={() => {
            setEditingId(undefined);
          }}
        />
      )}
    </div>
  );
}

interface PantryRowProps {
  readonly entry: PantryEntry;
  readonly search: string;
  readonly onEditStock: () => void;
  readonly onToggleLow: () => void;
}

function PantryRow({ entry, search, onEditStock, onToggleLow }: PantryRowProps) {
  const { product: p, quantity, low, empty } = entry;
  return (
    <li className="flex items-stretch">
      <Link
        to={productPath(p.id)}
        state={backState(search)}
        className="flex min-h-14 min-w-0 flex-1 flex-col justify-center py-2.5 pl-4 active:bg-neutral-100 dark:active:bg-neutral-800"
      >
        <span className="font-medium">{p.name}</span>
        <span className="text-sm text-neutral-600 tabular-nums dark:text-neutral-400">
          {formatMacros(p)}{' '}
          <span className="text-neutral-400">/ 100 {p.baseUnit === 'ml' ? 'ml' : 'g'}</span>
          {p.baseUnit === 'szt' && p.gramsPerPiece !== undefined && (
            <span className="text-neutral-400">
              {' '}
              · 1 {UNIT_LABELS.szt} = {p.gramsPerPiece} g
            </span>
          )}
        </span>
        {p.packageLabel !== undefined && (
          <span className="text-xs text-neutral-500">{p.packageLabel}</span>
        )}
      </Link>
      {p.isStaple ? (
        <button
          type="button"
          aria-pressed={low}
          aria-label={`Kończy się: ${p.name}`}
          onClick={onToggleLow}
          className="flex min-w-24 shrink-0 items-center justify-end pr-4 pl-2 active:bg-neutral-100 dark:active:bg-neutral-800"
        >
          {low ? (
            <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
              <TriangleAlert aria-hidden="true" className="size-3.5" />
              Kończy się
            </span>
          ) : (
            <span className="rounded-full border border-neutral-200 px-2 py-1 text-xs text-neutral-500 dark:border-neutral-700">
              zawsze w domu
            </span>
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={onEditStock}
          aria-label={`Zmień stan: ${p.name}`}
          className="flex min-w-24 shrink-0 items-center justify-end gap-1 pr-4 pl-2 active:bg-neutral-100 dark:active:bg-neutral-800"
        >
          {empty ? (
            <span className="text-sm text-neutral-400">brak</span>
          ) : (
            <span className="font-semibold tabular-nums">
              {formatQuantity(quantity, p.baseUnit)}
            </span>
          )}
          <Pencil aria-hidden="true" className="size-4 text-neutral-300" />
        </button>
      )}
    </li>
  );
}
