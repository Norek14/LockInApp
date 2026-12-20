import type { Id, Product } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import { err, ok, type Result } from '../../domain/shared/result';
import { slugify, uniqueSlug } from '../../domain/slug';
import type { AppServices } from '../services';
import { productFormSchema, type ProductFormValues } from './product-form';

export interface SaveProductCommand {
  /** Brak = nowy produkt. */
  readonly id?: Id;
  readonly values: ProductFormValues;
}

/**
 * Dodaje lub edytuje produkt (US-2.2). Nowy dostaje slug z nazwy (`-2`, `-3`… przy kolizji);
 * przy edycji slug i id zostają, bo slug to klucz ponownego importu z arkusza.
 * Makro przepisów liczymy w locie z produktów, więc zmiana kcal od razu je przelicza.
 */
export async function saveProduct(
  services: Pick<AppServices, 'products' | 'unitOfWork' | 'ids'>,
  command: SaveProductCommand,
): Promise<Result<Product, DomainError>> {
  const parsed = productFormSchema.safeParse(command.values);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    return err({ code: 'PRODUCT_INVALID', message: issue?.message ?? 'Niepoprawne dane produktu' });
  }
  const input = parsed.data;
  const { products, unitOfWork, ids } = services;

  return unitOfWork.run(async () => {
    let identity: Pick<Product, 'id' | 'slug' | 'archivedAt'>;
    if (command.id === undefined) {
      const base = slugify(input.name);
      const taken = new Set<string>();
      // Sprawdzamy kolejnych kandydatów (`base`, `base-2`…), aż trafimy na wolny slug.
      let slug = base;
      while ((await products.getBySlug(slug)) !== undefined) {
        taken.add(slug);
        slug = uniqueSlug(base, (candidate) => taken.has(candidate));
      }
      identity = { id: ids.next(), slug };
    } else {
      const existing = await products.getById(command.id);
      if (existing === undefined) {
        return err({ code: 'PRODUCT_NOT_FOUND', message: 'Nie znaleziono produktu' });
      }
      identity = {
        id: existing.id,
        slug: existing.slug,
        ...(existing.archivedAt !== undefined && { archivedAt: existing.archivedAt }),
      };
    }

    const product: Product = { ...identity, ...input };
    await products.save(product);
    return ok(product);
  });
}
