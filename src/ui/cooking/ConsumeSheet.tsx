import { useLiveQuery } from 'dexie-react-hooks';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import type { Id, Product } from '../../domain/model';
import {
  checkConsumption,
  formatQuantity,
  missingIngredients,
  missingText,
  recipeConsumption,
} from '../../domain/pantry';
import { portionsText } from '../../domain/shared/plural';
import { BottomSheet } from '../components/BottomSheet';
import { Stepper } from '../components/Stepper';
import { useServices } from '../services/services-context';

interface ConsumeSheetProps {
  readonly title: string;
  readonly description?: string;
  readonly recipeId: Id;
  readonly initialPortions: number;
  readonly maxPortions: number;
  /** Etykiety steppera, np. „Ugotowane porcje” / „Mniej ugotowanych porcji”. */
  readonly stepperLabels: {
    readonly group: string;
    readonly decrement: string;
    readonly increment: string;
  };
  /** Tekst przycisku zapisu, np. „Ugotowałem 4 porcje”. */
  readonly confirmLabel: (portions: number) => string;
  /** `true` = zapisano, panel się zamyka. */
  readonly onConfirm: (portions: number) => Promise<boolean>;
  readonly onClose: () => void;
}

/**
 * Wspólny panel zużycia przepisu („Ugotowałem” US-5.1, „Zjadłem” US-5.2): liczba porcji
 * i podgląd, co zejdzie ze spiżarni, z ostrzeżeniem o brakach.
 */
export function ConsumeSheet({
  title,
  description,
  recipeId,
  initialPortions,
  maxPortions,
  stepperLabels,
  confirmLabel,
  onConfirm,
  onClose,
}: ConsumeSheetProps) {
  const [portions, setPortions] = useState(initialPortions);
  const [saving, setSaving] = useState(false);
  const preview = useConsumptionPreview(recipeId, portions);

  const confirm = async () => {
    setSaving(true);
    const saved = await onConfirm(portions);
    setSaving(false);
    if (saved) onClose();
  };

  return (
    <BottomSheet
      title={title}
      {...(description !== undefined && { description })}
      onClose={onClose}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">Ile porcji?</span>
        <Stepper
          value={portions}
          min={1}
          max={Math.max(1, maxPortions)}
          onChange={setPortions}
          label={stepperLabels.group}
          decrementLabel={stepperLabels.decrement}
          incrementLabel={stepperLabels.increment}
          format={portionsText}
        />
      </div>

      {preview && preview.missing.length > 0 && (
        <div
          role="note"
          aria-label="Braki w spiżarni"
          className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100"
        >
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p>
            <span className="font-semibold">{missingText(preview.missing)}</span>. Możesz mimo to
            potwierdzić — stan spadnie do 0, a różnica zapisze się jako korekta.
          </p>
        </div>
      )}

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
        disabled={saving || maxPortions < 1}
        onClick={() => void confirm()}
        className="min-h-12 rounded-xl bg-emerald-600 font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
      >
        {confirmLabel(portions)}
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
function useConsumptionPreview(recipeId: Id, portions: number) {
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
    return {
      lines,
      staples,
      missing: missingIngredients(ingredients, products, portions, stocks),
    };
  }, [services, recipeId, portions]);
}
