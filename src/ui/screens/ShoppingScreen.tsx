import { Check, ShoppingBasket } from 'lucide-react';
import { Link } from 'react-router';
import { togglePurchased } from '../../application/shopping/toggle-check';
import { formatQuantity } from '../../domain/pantry';
import type { ShoppingLine } from '../../domain/shopping';
import { Screen } from '../components/Screen';
import { useSelectedWeek } from '../plan/useSelectedWeek';
import { WeekNav } from '../plan/WeekNav';
import { CATEGORY_LABELS } from '../products/labels';
import { PLAN_PATH } from '../recipes/paths';
import { useServices } from '../services/services-context';
import { useShoppingList, type ShoppingView } from '../shopping/useShoppingList';
import { useToast } from '../toast/toast-context';

/** Lista zakupów z planu i stanu spiżarni (US-7.1); odhaczenie = zakup do spiżarni (US-7.2). */
export function ShoppingScreen() {
  const { week, current, goTo } = useSelectedWeek();
  const view = useShoppingList(week);
  return (
    <Screen title="Zakupy">
      <div className="flex flex-col gap-4">
        <WeekNav week={week} current={current} onChange={goTo} />
        {view === undefined ? (
          <p role="status" className="py-8 text-center text-neutral-500">
            Liczę listę zakupów…
          </p>
        ) : (
          <ShoppingContent view={view} week={week} current={current} />
        )}
      </div>
    </Screen>
  );
}

function ShoppingContent({
  view,
  week,
  current,
}: {
  readonly view: ShoppingView;
  readonly week: string;
  readonly current: string;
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
      <p aria-live="polite" className="text-sm text-neutral-600 dark:text-neutral-400">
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
              <ShoppingRow key={line.product.id} line={line} onToggle={() => void toggle(line)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** „1 opak. (~500 g), brakuje 500 g”, „1 opak. · kończy się”, „Kupione: 2 opak. (~900 g) — w spiżarni”. */
function shoppingDetail(line: ShoppingLine): string {
  const { product, packages } = line;
  const packs = `${String(packages)} opak.`;
  if (line.reason === 'low') return line.checked ? `Kupione: ${packs}` : `${packs} · kończy się`;
  const amount = formatQuantity(packages * product.packageSize, product.baseUnit);
  const base = `${packs} (~${amount})`;
  if (line.checked) return `Kupione: ${base} — w spiżarni`;
  return line.missing > 0
    ? `${base}, brakuje ${formatQuantity(line.missing, product.baseUnit)}`
    : base;
}

function ShoppingRow({
  line,
  onToggle,
}: {
  readonly line: ShoppingLine;
  readonly onToggle: () => void;
}) {
  return (
    <li>
      <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2.5 active:bg-neutral-100 dark:active:bg-neutral-800">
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
    </li>
  );
}
