import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { productHistory, type StockHistoryEntry } from '../../application/pantry/product-history';
import type { BaseUnit, StockMovementReason } from '../../domain/model';
import { formatQuantity } from '../../domain/pantry';
import { formatBackupDateTime } from '../backup/format';
import { Screen } from '../components/Screen';
import { useServices } from '../services/services-context';
import { openedFromForm, productPath, readBack } from './paths';

const PAGE_SIZE = 30;

const REASONS: Record<StockMovementReason, string> = {
  PURCHASE: 'Zakup',
  COOK: 'Gotowanie',
  EAT: 'Zjedzenie',
  ADJUST: 'Korekta stanu',
  IMPORT: 'Import',
};

function entryTitle({ reason, undo, clip }: StockHistoryEntry): string {
  const label = clip ? 'Wyrównanie stanu' : REASONS[reason];
  return undo ? `Cofnięcie: ${label.toLocaleLowerCase('pl')}` : label;
}

/** Historia ruchów produktu (`/spizarnia/produkt/:id/historia`) — US-4.5. */
export function ProductHistoryScreen() {
  const { id = '' } = useParams();
  const state: unknown = useLocation().state;
  const listBack = readBack(state);
  const services = useServices();
  const [visible, setVisible] = useState(PAGE_SIZE);
  // `null` = brak produktu; `undefined` = jeszcze wczytuję.
  const data = useLiveQuery(async () => {
    const product = await services.products.getById(id);
    return product ? { product, entries: await productHistory(services, id) } : null;
  }, [services, id]);

  const backTo = openedFromForm(state) ? productPath(id) : listBack;
  const backState = { back: listBack };

  if (!data) {
    return (
      <Screen title="Historia" backTo={backTo} backState={backState}>
        {data === undefined ? (
          <p role="status" className="py-8 text-center text-neutral-500">
            Wczytuję historię…
          </p>
        ) : (
          <>
            <p className="py-8 text-center">Nie znaleziono produktu.</p>
            <Link to={listBack} className="block text-center font-semibold text-emerald-700">
              Wróć do listy
            </Link>
          </>
        )}
      </Screen>
    );
  }

  const { product, entries } = data;
  return (
    <Screen title="Historia" backTo={backTo} backState={backState}>
      <h2 className="pb-3 text-lg font-semibold">{product.name}</h2>
      {entries.length === 0 ? (
        <p className="py-8 text-center text-neutral-500">
          Brak ruchów — stan tego produktu jeszcze się nie zmieniał.
        </p>
      ) : (
        <ul
          aria-label="Ruchy produktu"
          className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
        >
          {entries.slice(0, visible).map((entry) => (
            <HistoryRow key={entry.id} entry={entry} unit={product.baseUnit} />
          ))}
        </ul>
      )}
      {entries.length > visible && (
        <button
          type="button"
          onClick={() => {
            setVisible((current) => current + PAGE_SIZE);
          }}
          className="mt-3 min-h-12 w-full rounded-xl border border-neutral-300 font-semibold text-emerald-700 dark:border-neutral-700 dark:text-emerald-400"
        >
          Pokaż starsze ({entries.length - visible})
        </button>
      )}
    </Screen>
  );
}

function HistoryRow({
  entry,
  unit,
}: {
  readonly entry: StockHistoryEntry;
  readonly unit: BaseUnit;
}) {
  const positive = entry.delta > 0;
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-col">
        <span className="font-medium">{entryTitle(entry)}</span>
        {entry.recipeName !== undefined && (
          <span className="text-sm text-neutral-600 dark:text-neutral-400">{entry.recipeName}</span>
        )}
        <span className="text-xs text-neutral-500">{formatBackupDateTime(entry.createdAt)}</span>
      </div>
      <div className="flex shrink-0 flex-col items-end tabular-nums">
        <span
          className={`font-semibold ${positive ? 'text-emerald-700 dark:text-emerald-400' : ''}`}
        >
          {positive ? '+' : '−'}
          {formatQuantity(Math.abs(entry.delta), unit)}
        </span>
        {entry.balance !== undefined && (
          <span className="text-xs text-neutral-500">
            stan: {formatQuantity(entry.balance, unit)}
          </span>
        )}
      </div>
    </li>
  );
}
