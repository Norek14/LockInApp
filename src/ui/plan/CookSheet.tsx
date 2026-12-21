import { useLiveQuery } from 'dexie-react-hooks';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { cookPlanItem } from '../../application/cooking/cook-plan-item';
import type { Id, Product } from '../../domain/model';
import { checkConsumption, formatQuantity, recipeConsumption } from '../../domain/pantry';
import { portionsText } from '../../domain/shared/plural';
import { BottomSheet } from '../components/BottomSheet';
import { Stepper } from '../components/Stepper';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import type { PlanEntry } from './useWeekPlan';

interface CookSheetProps {
  readonly weekPlanId: Id;
  readonly entry: PlanEntry;
  readonly onClose: () => void;
}

/** „Ugotowałem N porcji” (US-5.1): porcje (domyślnie pozostałe), co zejdzie ze spiżarni. */
export function CookSheet({ weekPlanId, entry, onClose }: CookSheetProps) {
  const { item, recipe } = entry;
  const name = recipe?.name ?? 'Usunięty przepis';
  const remaining = item.portions - item.portionsDone;
  const services = useServices();
  const toast = useToast();
  const [portions, setPortions] = useState(Math.max(1, remaining));
  const [saving, setSaving] = useState(false);
  const preview = useCookPreview(item.recipeId, portions);

  const cook = async () => {
    setSaving(true);
    const result = await cookPlanItem(services, {
      weekPlanId,
      recipeId: item.recipeId,
      portions,
    });
    setSaving(false);
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    toast.show(`${name}: ugotowano ${portionsText(portions)}`, 'success');
    onClose();
  };

  return (
    <BottomSheet
      title={`Ugotowałem: ${name}`}
      description={`Ugotowane ${String(item.portionsDone)} z ${portionsText(item.portions)}`}
      onClose={onClose}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">Ile porcji?</span>
        <Stepper
          value={portions}
          min={1}
          max={Math.max(1, remaining)}
          onChange={setPortions}
          label="Ugotowane porcje"
          decrementLabel="Mniej ugotowanych porcji"
          incrementLabel="Więcej ugotowanych porcji"
          format={portionsText}
        />
      </div>

      {preview && (
        <section aria-label="Zejdzie ze spiżarni" className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-neutral-500">Zejdzie ze spiżarni</h3>
          {preview.lines.length === 0 ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Nic — przepis ma tylko produkty „zawsze w domu”.
            </p>
          ) : (
            <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
              {preview.lines.map(({ product, quantity, available, missing }) => (
                <li key={product.id} aria-label={product.name} className="flex flex-col text-sm">
                  <span className="flex justify-between gap-3">
                    <span>{product.name}</span>
                    <span className="shrink-0 font-semibold tabular-nums">
                      −{formatQuantity(quantity, product.baseUnit)}
                    </span>
                  </span>
                  {missing > 0 && (
                    <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                      <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />W spiżarni{' '}
                      {formatQuantity(available, product.baseUnit)} — stan spadnie do 0
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {preview.staples.length > 0 && (
            <p className="text-xs text-neutral-500">
              Bez zmian („zawsze w domu”): {preview.staples.map((p) => p.name).join(', ')}
            </p>
          )}
        </section>
      )}

      <button
        type="button"
        disabled={saving || remaining < 1}
        onClick={() => void cook()}
        className="min-h-12 rounded-xl bg-emerald-600 font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
      >
        Ugotowałem {portionsText(portions)}
      </button>
    </BottomSheet>
  );
}

interface PreviewLine {
  readonly product: Product;
  readonly quantity: number;
  readonly available: number;
  readonly missing: number;
}

/** Podgląd zużycia na żywo (stan może się zmienić w tle). */
function useCookPreview(recipeId: Id, portions: number) {
  const services = useServices();
  return useLiveQuery(async () => {
    const [ingredients, products, stocks] = await Promise.all([
      services.recipes.getIngredients(recipeId),
      services.products.list({ includeArchived: true }),
      services.pantryStock.list(),
    ]);
    const byId = new Map(products.map((p) => [p.id, p]));
    const lines = checkConsumption(recipeConsumption(ingredients, products, portions), stocks)
      .flatMap((line): PreviewLine[] => {
        const product = byId.get(line.productId);
        return product ? [{ ...line, product }] : [];
      })
      .sort((a, b) => a.product.name.localeCompare(b.product.name, 'pl'));
    const staples = ingredients
      .flatMap((i) => byId.get(i.productId) ?? [])
      .filter((p) => p.isStaple);
    return { lines, staples };
  }, [services, recipeId, portions]);
}
