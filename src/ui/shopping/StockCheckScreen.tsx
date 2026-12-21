import { Check, ChevronLeft, ClipboardCheck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { applyStockCheck } from '../../application/pantry/apply-stock-check';
import { stockQuantitySchema } from '../../application/pantry/adjust-stock';
import type { Id } from '../../domain/model';
import { formatQuantity } from '../../domain/pantry';
import { plural } from '../../domain/shared/plural';
import type { StockCheckItem } from '../../domain/shopping';
import { Field } from '../components/Field';
import { Screen } from '../components/Screen';
import { useSelectedWeek } from '../plan/useSelectedWeek';
import { UNIT_LABELS } from '../products/labels';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { SHOPPING_PATH } from './paths';
import { useStockCheckItems } from './useStockCheck';

/**
 * „Kontrola przed zakupami” (US-4.4): produkty z planu jeden po drugim — „Zgadza się”
 * albo faktyczna ilość. Korekty zapisują się razem (jedna paczka ADJUST) na końcu.
 */
export function StockCheckScreen() {
  const { week, current } = useSelectedWeek();
  const back = week === current ? SHOPPING_PATH : `${SHOPPING_PATH}?tydzien=${week}`;
  const items = useStockCheckItems(week);
  // Lista ustalona na starcie — kolejne karty nie przeskakują, gdy stan zmieni się w tle.
  const [snapshot, setSnapshot] = useState<StockCheckItem[]>();
  if (items && !snapshot) setSnapshot(items);

  return (
    <Screen title="Kontrola przed zakupami" backTo={back}>
      {snapshot === undefined ? (
        <p role="status" className="py-8 text-center text-neutral-500">
          Wczytuję produkty…
        </p>
      ) : snapshot.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <ClipboardCheck aria-hidden="true" className="size-12 text-neutral-400" />
          <p className="font-semibold">Nie ma czego sprawdzać</p>
          <p className="max-w-xs text-sm text-neutral-600 dark:text-neutral-400">
            Kontrola obejmuje produkty potrzebne w planie tygodnia (bez „zawsze w domu”).
          </p>
        </div>
      ) : (
        <StockCheckCards items={snapshot} back={back} />
      )}
    </Screen>
  );
}

function StockCheckCards({
  items,
  back,
}: {
  readonly items: readonly StockCheckItem[];
  readonly back: string;
}) {
  const services = useServices();
  const toast = useToast();
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [counts, setCounts] = useState<ReadonlyMap<Id, number>>(new Map());
  const [saving, setSaving] = useState(false);
  const item = items[index];

  const finish = async (final: ReadonlyMap<Id, number>) => {
    setSaving(true);
    const result = await applyStockCheck(services, {
      counts: [...final].map(([productId, quantity]) => ({ productId, quantity })),
    });
    setSaving(false);
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    const fixes = result.value.movements.length;
    toast.show(
      fixes === 0
        ? 'Kontrola zakończona — stan się zgadza'
        : `Kontrola zakończona: ${String(fixes)} ${plural(fixes, 'korekta', 'korekty', 'korekt')}`,
      'success',
    );
    void navigate(back);
  };

  const answer = (quantity: number) => {
    if (!item) return;
    const next = new Map(counts).set(item.product.id, quantity);
    setCounts(next);
    if (index + 1 < items.length) setIndex(index + 1);
    else void finish(next);
  };

  if (!item) return null;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <p className="text-sm text-neutral-600 tabular-nums dark:text-neutral-400">
          Produkt {index + 1} z {items.length}
        </p>
        <div
          role="progressbar"
          aria-label="Postęp kontroli"
          aria-valuemin={0}
          aria-valuemax={items.length}
          aria-valuenow={index}
          className="h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
        >
          <div
            className="h-full bg-emerald-600 motion-safe:transition-[width]"
            style={{ width: `${String((index / items.length) * 100)}%` }}
          />
        </div>
      </div>
      <StockCheckCard
        key={item.product.id}
        item={item}
        initial={counts.get(item.product.id)}
        saving={saving}
        onAnswer={answer}
      />
      {index > 0 && (
        <button
          type="button"
          disabled={saving}
          onClick={() => {
            setIndex(index - 1);
          }}
          className="flex min-h-11 items-center gap-1 self-start font-semibold text-emerald-700 dark:text-emerald-400"
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
          Poprzedni produkt
        </button>
      )}
    </div>
  );
}

function StockCheckCard({
  item,
  initial,
  saving,
  onAnswer,
}: {
  readonly item: StockCheckItem;
  readonly initial: number | undefined;
  readonly saving: boolean;
  readonly onAnswer: (quantity: number) => void;
}) {
  const { product, inStock, needed } = item;
  const [text, setText] = useState(initial === undefined ? '' : String(initial));
  const [error, setError] = useState<string>();

  const saveTyped = () => {
    const parsed = stockQuantitySchema.safeParse(text);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    onAnswer(parsed.data);
  };

  return (
    <section
      aria-labelledby="check-product"
      className="flex flex-col gap-4 rounded-3xl bg-white p-5 shadow-sm dark:bg-neutral-900"
    >
      <div className="flex flex-col gap-1">
        <h2 id="check-product" className="text-2xl font-bold">
          {product.name}
        </h2>
        <p className="text-neutral-600 tabular-nums dark:text-neutral-400">
          W aplikacji:{' '}
          <span className="font-semibold">{formatQuantity(inStock, product.baseUnit)}</span> · na
          plan: {formatQuantity(needed, product.baseUnit)}
        </p>
      </div>
      <button
        type="button"
        disabled={saving}
        onClick={() => {
          onAnswer(inStock);
        }}
        className="flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-lg font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
      >
        <Check aria-hidden="true" className="size-6" />
        Zgadza się
      </button>
      <form
        noValidate
        aria-label="Faktyczna ilość"
        onSubmit={(e) => {
          e.preventDefault();
          saveTyped();
        }}
        className="flex flex-col gap-3"
      >
        <Field label={`Faktycznie mam (${UNIT_LABELS[product.baseUnit]})`} error={error}>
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
        <button
          type="submit"
          disabled={saving}
          className="min-h-12 rounded-xl border border-emerald-600 font-semibold text-emerald-700 active:bg-emerald-50 disabled:opacity-60 dark:text-emerald-400 dark:active:bg-emerald-950"
        >
          Zapisz ilość
        </button>
      </form>
    </section>
  );
}
