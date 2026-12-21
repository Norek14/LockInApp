import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Pencil, Plus, Share, ShoppingBasket } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { togglePurchased } from '../../application/shopping/toggle-check';
import type { Id, Product } from '../../domain/model';
import { formatQuantity } from '../../domain/pantry';
import type { ShoppingLine } from '../../domain/shopping';
import { Screen } from '../components/Screen';
import { useSelectedWeek } from '../plan/useSelectedWeek';
import { formatWeekRange } from '../plan/format';
import { WeekNav } from '../plan/WeekNav';
import { CATEGORY_LABELS } from '../products/labels';
import { ProductPicker } from '../recipes/ProductPicker';
import { PLAN_PATH } from '../recipes/paths';
import { useServices } from '../services/services-context';
import { ShoppingItemSheet } from '../shopping/ShoppingItemSheet';
import { StockCheckLink } from '../shopping/StockCheckLink';
import { packagesAmount, shoppingListText } from '../shopping/shopping-text';
import { useShoppingList, type ShoppingView } from '../shopping/useShoppingList';
import { useToast } from '../toast/toast-context';

type Sheet =
  | { readonly kind: 'pick' }
  | { readonly kind: 'add'; readonly product: Product }
  | { readonly kind: 'edit'; readonly line: ShoppingLine };

/**
 * Lista zakupów z planu i stanu spiżarni (US-7.1); odhaczenie = zakup do spiżarni (US-7.2);
 * zmiana liczby opakowań i ręczne pozycje (US-7.3).
 */
export function ShoppingScreen() {
  const { week, current, goTo } = useSelectedWeek();
  const view = useShoppingList(week);
  const [sheet, setSheet] = useState<Sheet>();
  const close = () => {
    setSheet(undefined);
  };
  const onList = new Set(view?.sections.flatMap((s) => s.lines.map((l) => l.product.id)));

  return (
    <Screen
      title="Zakupy"
      action={
        view && (
          <button
            type="button"
            onClick={() => {
              setSheet({ kind: 'pick' });
            }}
            className="flex min-h-11 items-center gap-1 px-2 font-semibold text-emerald-700 dark:text-emerald-400"
          >
            <Plus aria-hidden="true" className="size-5" />
            Dodaj
          </button>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <WeekNav week={week} current={current} onChange={goTo} />
        {view !== undefined && view.plannedRecipes > 0 && (
          <StockCheckLink week={week} current={current} />
        )}
        {view === undefined ? (
          <p role="status" className="py-8 text-center text-neutral-500">
            Liczę listę zakupów…
          </p>
        ) : (
          <ShoppingContent
            view={view}
            week={week}
            current={current}
            onEdit={(line) => {
              setSheet({ kind: 'edit', line });
            }}
          />
        )}
      </div>
      {view && sheet?.kind === 'pick' && (
        <ShoppingProductPicker
          onList={onList}
          onPick={(product) => {
            setSheet({ kind: 'add', product });
          }}
          onClose={close}
        />
      )}
      {view && sheet?.kind === 'add' && (
        <ShoppingItemSheet
          weekPlanId={view.plan.id}
          product={sheet.product}
          packages={1}
          mode="add"
          onClose={close}
        />
      )}
      {view && sheet?.kind === 'edit' && (
        <ShoppingItemSheet
          weekPlanId={view.plan.id}
          product={sheet.line.product}
          packages={sheet.line.packages}
          mode="edit"
          removable={sheet.line.reason === 'manual'}
          onClose={close}
        />
      )}
    </Screen>
  );
}

function ShoppingProductPicker({
  onList,
  onPick,
  onClose,
}: {
  readonly onList: ReadonlySet<Id>;
  readonly onPick: (product: Product) => void;
  readonly onClose: () => void;
}) {
  const { products } = useServices();
  const all = useLiveQuery(() => products.list(), [products]);
  return (
    <ProductPicker
      title="Dodaj do listy"
      selectedLabel="Na liście"
      products={all ?? []}
      selected={onList}
      onPick={onPick}
      onClose={onClose}
    />
  );
}

function ShoppingContent({
  view,
  week,
  current,
  onEdit,
}: {
  readonly view: ShoppingView;
  readonly week: string;
  readonly current: string;
  readonly onEdit: (line: ShoppingLine) => void;
}) {
  const services = useServices();
  const toast = useToast();
  const lines = view.sections.flatMap((s) => s.lines);
  const left = lines.filter((l) => !l.checked).length;
  const planLink = week === current ? PLAN_PATH : `${PLAN_PATH}?tydzien=${week}`;

  const toggle = async (line: ShoppingLine) => {
    // Krótka wibracja przy odhaczeniu (Android; iOS nie ma Vibration API).
    if (!line.checked && 'vibrate' in navigator) navigator.vibrate(15);
    const result = await togglePurchased(services, {
      weekPlanId: view.plan.id,
      productId: line.product.id,
      checked: !line.checked,
      packages: line.packages,
    });
    if (!result.ok) toast.showError(result.error);
  };

  const share = async () => {
    try {
      const outcome = await services.share.share({
        title: 'Lista zakupów',
        text: shoppingListText(`Zakupy: ${formatWeekRange(week)}`, view.sections),
      });
      if (outcome === 'copied') toast.show('Skopiowano listę do schowka', 'success');
    } catch {
      toast.showError({ code: 'SHARE_FAILED', message: 'Nie udało się udostępnić listy' });
    }
  };

  if (lines.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-center">
        <ShoppingBasket aria-hidden="true" className="size-12 text-neutral-400" />
        {view.plannedRecipes === 0 ? (
          <>
            <p className="font-semibold">Nic do kupienia</p>
            <p className="max-w-xs text-sm text-neutral-600 dark:text-neutral-400">
              Lista liczy się z planu tygodnia i stanu spiżarni. Dodaj przepisy do planu.
            </p>
            <Link
              to={planLink}
              className="flex min-h-11 items-center rounded-xl bg-emerald-600 px-5 font-semibold text-white active:bg-emerald-700"
            >
              Przejdź do planu
            </Link>
          </>
        ) : (
          <>
            <p className="font-semibold">Masz wszystko na ten plan</p>
            <p className="max-w-xs text-sm text-neutral-600 dark:text-neutral-400">
              Spiżarnia pokrywa porcje, które zostały do ugotowania.
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <p aria-live="polite" className="flex-1 text-sm text-neutral-600 dark:text-neutral-400">
          {left === 0 ? (
            <span className="flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
              <Check aria-hidden="true" className="size-4" />
              Wszystko kupione
            </span>
          ) : (
            <>
              Zostało <span className="font-semibold">{left}</span> z {lines.length}
            </>
          )}
        </p>
        {left > 0 && (
          <button
            type="button"
            onClick={() => void share()}
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 font-semibold text-emerald-700 active:bg-emerald-50 dark:text-emerald-400 dark:active:bg-emerald-950"
          >
            <Share aria-hidden="true" className="size-5" />
            Udostępnij
          </button>
        )}
      </div>
      {view.sections.map((section) => (
        <section key={section.category} aria-labelledby={`dzial-${section.category}`}>
          <h2
            id={`dzial-${section.category}`}
            className="mb-2 text-sm font-semibold tracking-wide text-neutral-500 uppercase"
          >
            {CATEGORY_LABELS[section.category]}
          </h2>
          <ul
            aria-label={CATEGORY_LABELS[section.category]}
            className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
          >
            {section.lines.map((line) => (
              <ShoppingRow
                key={line.product.id}
                line={line}
                onToggle={() => void toggle(line)}
                onEdit={() => {
                  onEdit(line);
                }}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** „1 opak. (~500 g), brakuje 500 g”, „1 opak. · kończy się”, „Kupione: 2 opak. (~900 g) — w spiżarni”. */
function shoppingDetail(line: ShoppingLine): string {
  const { product } = line;
  const base = packagesAmount(line);
  if (line.reason === 'low') return line.checked ? `Kupione: ${base}` : `${base} · kończy się`;
  if (line.checked) return `Kupione: ${base} — w spiżarni`;
  if (line.reason === 'manual') return `${base} · dodane ręcznie`;
  return line.missing > 0
    ? `${base}, brakuje ${formatQuantity(line.missing, product.baseUnit)}`
    : base;
}

function ShoppingRow({
  line,
  onToggle,
  onEdit,
}: {
  readonly line: ShoppingLine;
  readonly onToggle: () => void;
  readonly onEdit: () => void;
}) {
  // Staple nie liczymy w opakowaniach; kupionej pozycji nie zmieniamy (najpierw odznacz).
  const editable = !line.checked && line.reason !== 'low';
  return (
    <li className="flex items-center">
      <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 pl-4 active:bg-neutral-100 dark:active:bg-neutral-800">
        <input
          type="checkbox"
          checked={line.checked}
          onChange={onToggle}
          className="size-7 shrink-0 accent-emerald-600"
        />
        <span
          className={`flex min-w-0 flex-1 flex-col motion-safe:transition-opacity ${line.checked ? 'opacity-50' : ''}`}
        >
          <span className={`font-medium ${line.checked ? 'line-through' : ''}`}>
            {line.product.name}
          </span>
          <span className="text-sm text-neutral-600 tabular-nums dark:text-neutral-400">
            {shoppingDetail(line)}
          </span>
        </span>
      </label>
      {editable ? (
        <button
          type="button"
          aria-label={`Zmień liczbę: ${line.product.name}`}
          onClick={onEdit}
          className="flex size-14 shrink-0 items-center justify-center text-neutral-500 active:bg-neutral-100 dark:active:bg-neutral-800"
        >
          <Pencil aria-hidden="true" className="size-5" />
        </button>
      ) : (
        <span className="w-4 shrink-0" />
      )}
    </li>
  );
}
