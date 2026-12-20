import type { ImportSummary } from '../../application/import/apply-import';
import type { ChangeKind } from '../../application/import/diff';

export const KIND_LABELS: Readonly<Record<ChangeKind, string>> = {
  new: 'Nowe',
  changed: 'Zmienione',
  restore: 'Do przywrócenia',
  archive: 'Do archiwizacji',
  unchanged: 'Bez zmian',
};

/** Np. „Produkty: 2 nowe, 1 zmienione. Przepisy: 1 nowe.” */
export function summaryText(summary: ImportSummary): string {
  const part = (title: string, counts: ImportSummary['products']) => {
    const items = (
      [
        ['nowe', counts.new],
        ['zmienione', counts.changed],
        ['przywrócone', counts.restore],
        ['zarchiwizowane', counts.archive],
      ] as const
    )
      .filter(([, n]) => n > 0)
      .map(([label, n]) => `${String(n)} ${label}`);
    return items.length > 0 ? `${title}: ${items.join(', ')}.` : null;
  };
  const parts = [part('Produkty', summary.products), part('Przepisy', summary.recipes)].filter(
    (p) => p !== null,
  );
  return parts.length > 0 ? `Zaimportowano. ${parts.join(' ')}` : 'Brak zmian do zapisania.';
}
