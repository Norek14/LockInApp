import { formatQuantity } from '../../domain/pantry';
import type { ShoppingLine, ShoppingSection } from '../../domain/shopping';
import { CATEGORY_LABELS } from '../products/labels';

/** „1 opak. (~500 g)”; staple bez ilości: „1 opak.”. */
export function packagesAmount({ product, packages, reason }: ShoppingLine): string {
  const packs = `${String(packages)} opak.`;
  if (reason === 'low') return packs;
  return `${packs} (~${formatQuantity(packages * product.packageSize, product.baseUnit)})`;
}

/**
 * Lista do wysłania tekstem (US-7.4): tylko nieodhaczone pozycje, działami w kolejności
 * sklepu — np. do wklejenia w zamówienie online albo wysłania komuś.
 */
export function shoppingListText(title: string, sections: readonly ShoppingSection[]): string {
  const blocks = sections
    .map((section) => ({ section, lines: section.lines.filter((l) => !l.checked) }))
    .filter(({ lines }) => lines.length > 0)
    .map(({ section, lines }) =>
      [
        CATEGORY_LABELS[section.category],
        ...lines.map((line) => `- ${line.product.name} — ${packagesAmount(line)}`),
      ].join('\n'),
    );
  return [title, ...blocks].join('\n\n');
}
