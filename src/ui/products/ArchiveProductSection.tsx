import { useLiveQuery } from 'dexie-react-hooks';
import { Archive } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  activeRecipesUsing,
  archiveProduct,
  restoreProduct,
} from '../../application/products/archive-product';
import type { Product } from '../../domain/model';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { useUndoToast } from '../toast/useUndoToast';

/** „Archiwizuj produkt” w edycji (US-2.3) — zablokowane, gdy używa go aktywny przepis. */
export function ArchiveProductSection({
  product,
  back,
}: {
  readonly product: Product;
  readonly back: string;
}) {
  const services = useServices();
  const toast = useToast();
  const showUndo = useUndoToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const usedIn = useLiveQuery(
    () => activeRecipesUsing(services, product.id),
    [services, product.id],
  );

  const archive = async () => {
    setBusy(true);
    const result = await archiveProduct(services, { productId: product.id });
    setBusy(false);
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    showUndo(
      `Zarchiwizowano: ${product.name}`,
      () => restoreProduct(services, { productId: product.id }),
      `Przywrócono: ${product.name}`,
    );
    void navigate(back);
  };

  const blocked = usedIn === undefined || usedIn.length > 0;
  return (
    <section
      aria-labelledby="archive-product-heading"
      className="mt-8 flex flex-col gap-2 border-t border-neutral-200 pt-6 pb-24 dark:border-neutral-800"
    >
      <h2 id="archive-product-heading" className="text-sm font-semibold text-neutral-500 uppercase">
        Nie kupuję już tego produktu
      </h2>
      {usedIn !== undefined && usedIn.length > 0 ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Używany w przepisach: {usedIn.map((r) => r.name).join(', ')}. Usuń go z nich, żeby
          zarchiwizować produkt.
        </p>
      ) : (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Zniknie z list i wyboru składników; historia ruchów zostaje. Przywrócisz go w Więcej →
          Archiwum.
        </p>
      )}
      <button
        type="button"
        disabled={busy || blocked}
        onClick={() => void archive()}
        className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-neutral-300 font-semibold text-neutral-700 active:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300 dark:active:bg-neutral-800"
      >
        <Archive aria-hidden="true" className="size-5" />
        Archiwizuj produkt
      </button>
    </section>
  );
}
