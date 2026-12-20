import { slugify, uniqueSlug } from '../../domain/slug';

/**
 * Pierwszy wolny slug z nazwy (`base`, `base-2`…). `exists` odpytuje repozytorium — także
 * zarchiwizowane rekordy, bo unikalny indeks obejmuje wszystkie.
 */
export async function freeSlug(
  name: string,
  exists: (slug: string) => Promise<boolean>,
): Promise<string> {
  const base = slugify(name);
  const taken = new Set<string>();
  let slug = base;
  while (await exists(slug)) {
    taken.add(slug);
    slug = uniqueSlug(base, (candidate) => taken.has(candidate));
  }
  return slug;
}
