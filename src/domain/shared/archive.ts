/** Kopia rekordu bez daty archiwizacji (przywrócenie z „Archiwum”). */
export function unarchived<T extends { readonly archivedAt?: number }>(record: T): T {
  return Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'archivedAt')) as T;
}
