import { History } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { adjustStock, stockQuantitySchema } from '../../application/pantry/adjust-stock';
import { undoStockOperation } from '../../application/pantry/revert-batch';
import { formatQuantity, type PantryEntry } from '../../domain/pantry';
import { BottomSheet } from '../components/BottomSheet';
import { Field } from '../components/Field';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { useUndoToast } from '../toast/useUndoToast';
import { UNIT_LABELS } from './labels';
import { backState, productHistoryPath } from './paths';

interface StockSheetProps {
  readonly entry: PantryEntry;
  readonly onClose: () => void;
}

const BUTTON =
  'flex min-h-12 flex-1 items-center justify-center rounded-xl border border-neutral-300 px-2 text-sm font-semibold text-emerald-700 disabled:text-neutral-300 dark:border-neutral-700 dark:text-emerald-400 dark:disabled:text-neutral-700';

/** Ręczna korekta stanu (US-4.2): pole ilości, ±1 opakowanie, zapis jako ruch ADJUST. */
export function StockSheet({ entry, onClose }: StockSheetProps) {
  const { product } = entry;
  const services = useServices();
  const toast = useToast();
  const showUndo = useUndoToast();
  const { search } = useLocation();
  const [text, setText] = useState(String(entry.quantity));
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const parsed = stockQuantitySchema.safeParse(text);
  const value = parsed.success ? parsed.data : undefined;
  const pack = product.packageSize;
  const packLabel = formatQuantity(pack, product.baseUnit);
  const setValue = (next: number) => {
    setText(String(Math.max(0, next)));
    setError(undefined);
  };

  const save = async () => {
    setSaving(true);
    const result = await adjustStock(services, { productId: product.id, quantity: text });
    setSaving(false);
    if (!result.ok) {
      if (result.error.code === 'STOCK_INVALID') setError(result.error.message);
      else toast.showError(result.error);
      return;
    }
    if (result.value !== undefined) {
      const { batchId, delta } = result.value;
      showUndo(
        `${product.name}: ${formatQuantity(entry.quantity + delta, product.baseUnit)}`,
        () => undoStockOperation(services, { batchId }),
        `Cofnięto zmianę stanu: ${product.name}`,
      );
    }
    onClose();
  };

  return (
    <BottomSheet
      title={product.name}
      description={`Teraz: ${formatQuantity(entry.quantity, product.baseUnit)}`}
      onClose={onClose}
    >
      <form
        noValidate
        aria-label="Stan produktu"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex flex-col gap-4"
      >
        <Field
          label={`Stan (${UNIT_LABELS[product.baseUnit]})`}
          error={error}
          {...(value !== undefined &&
            product.baseUnit !== 'szt' &&
            value >= 1000 && { hint: `= ${formatQuantity(value, product.baseUnit)}` })}
        >
          {(props) => (
            <input
              {...props}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(undefined);
              }}
              inputMode="numeric"
              enterKeyHint="done"
              autoComplete="off"
              className="min-h-12 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-lg font-semibold tabular-nums aria-invalid:border-red-500 dark:border-neutral-700 dark:bg-neutral-900"
            />
          )}
        </Field>

        <div className="flex gap-2">
          <button
            type="button"
            disabled={value === undefined || value === 0}
            onClick={() => {
              setValue((value ?? 0) - pack);
            }}
            aria-label={`Odejmij opakowanie (${packLabel})`}
            className={BUTTON}
          >
            −1 opak.
          </button>
          <button
            type="button"
            disabled={value === undefined}
            onClick={() => {
              setValue((value ?? 0) + pack);
            }}
            aria-label={`Dodaj opakowanie (${packLabel})`}
            className={BUTTON}
          >
            +1 opak.
          </button>
          <button
            type="button"
            disabled={value === 0}
            onClick={() => {
              setValue(0);
            }}
            className={BUTTON}
          >
            Brak
          </button>
        </div>
        <p className="-mt-2 text-xs text-neutral-500">
          Opakowanie: {product.packageLabel ?? packLabel}
        </p>

        <button
          type="submit"
          disabled={saving}
          className="min-h-12 rounded-xl bg-emerald-600 font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
        >
          Zapisz stan
        </button>
        <Link
          to={productHistoryPath(product.id)}
          state={backState(search)}
          className="flex min-h-11 items-center justify-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400"
        >
          <History aria-hidden="true" className="size-5" />
          Historia ruchów
        </Link>
      </form>
    </BottomSheet>
  );
}
