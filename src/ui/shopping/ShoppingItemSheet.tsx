import { useState } from 'react';
import {
  addShoppingItem,
  MAX_SHOPPING_PACKAGES,
  removeShoppingItem,
  setShoppingPackages,
} from '../../application/shopping/edit-shopping-list';
import type { Id, Product } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import type { Result } from '../../domain/shared/result';
import { formatQuantity } from '../../domain/pantry';
import { BottomSheet } from '../components/BottomSheet';
import { Stepper } from '../components/Stepper';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';

interface ShoppingItemSheetProps {
  readonly weekPlanId: Id;
  readonly product: Product;
  readonly packages: number;
  /** `add` = nowa ręczna pozycja; `edit` = zmiana liczby opakowań pozycji z listy. */
  readonly mode: 'add' | 'edit';
  /** Pozycja dodana ręcznie — można ją usunąć z listy. */
  readonly removable?: boolean;
  readonly onClose: () => void;
}

const packagesText = (product: Product, n: number) =>
  `${String(n)} opak. (~${formatQuantity(n * product.packageSize, product.baseUnit)})`;

/** Liczba opakowań na liście zakupów i ręczne pozycje (US-7.3). */
export function ShoppingItemSheet({
  weekPlanId,
  product,
  packages: initial,
  mode,
  removable = false,
  onClose,
}: ShoppingItemSheetProps) {
  const services = useServices();
  const toast = useToast();
  const [packages, setPackages] = useState(Math.min(Math.max(1, initial), MAX_SHOPPING_PACKAGES));
  const [saving, setSaving] = useState(false);
  const single = formatQuantity(product.packageSize, product.baseUnit);

  const run = async (action: () => Promise<Result<unknown, DomainError>>, message: string) => {
    setSaving(true);
    try {
      const result = await action();
      if (!result.ok) {
        toast.showError(result.error);
        return;
      }
      toast.show(message, 'success');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const command = { weekPlanId, productId: product.id, packages };
  const save = () =>
    mode === 'add'
      ? run(() => addShoppingItem(services, command), `Dodano do listy: ${product.name}`)
      : run(
          () => setShoppingPackages(services, command),
          `${product.name}: ${packagesText(product, packages)}`,
        );
  const remove = () =>
    run(
      () => removeShoppingItem(services, { weekPlanId, productId: product.id }),
      `Usunięto z listy: ${product.name}`,
    );

  return (
    <BottomSheet
      title={product.name}
      description={`Opakowanie: ${product.packageLabel ?? single}`}
      onClose={onClose}
    >
      <Stepper
        value={packages}
        min={1}
        max={MAX_SHOPPING_PACKAGES}
        onChange={setPackages}
        label="Liczba opakowań"
        decrementLabel="Mniej opakowań"
        incrementLabel="Więcej opakowań"
        format={(n) => packagesText(product, n)}
        disabled={saving}
      />
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => void save()}
          className="min-h-12 rounded-xl bg-emerald-600 px-4 font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
        >
          {mode === 'add' ? 'Dodaj do listy' : 'Zapisz'}
        </button>
        {removable && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void remove()}
            className="min-h-12 rounded-xl px-4 font-semibold text-red-700 active:bg-red-50 dark:text-red-400 dark:active:bg-red-950"
          >
            Usuń z listy
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
