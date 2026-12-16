/** Błąd o tej samej nazwie co w IndexedDB/Dexie, żeby testy kontraktu działały dla obu implementacji. */
export class ConstraintError extends Error {
  override readonly name = 'ConstraintError';
}

type KeyOf<T> = (row: T) => string;

/** Minimalna tabela w pamięci: klucz główny + unikalne indeksy, kopiowanie przy zapisie i odczycie. */
export class InMemoryTable<T> {
  private rows = new Map<string, T>();

  constructor(
    private readonly primaryKey: KeyOf<T>,
    private readonly uniqueIndexes: readonly KeyOf<T>[] = [],
  ) {}

  get(key: string): T | undefined {
    const row = this.rows.get(key);
    return row === undefined ? undefined : structuredClone(row);
  }

  find(predicate: (row: T) => boolean): T | undefined {
    for (const row of this.rows.values()) if (predicate(row)) return structuredClone(row);
    return undefined;
  }

  filter(predicate: (row: T) => boolean = () => true): T[] {
    return [...this.rows.values()].filter(predicate).map((row) => structuredClone(row));
  }

  put(row: T): void {
    this.assertUnique(row);
    this.rows.set(this.primaryKey(row), structuredClone(row));
  }

  add(row: T): void {
    if (this.rows.has(this.primaryKey(row))) {
      throw new ConstraintError(`Duplikat klucza ${this.primaryKey(row)}`);
    }
    this.put(row);
  }

  delete(key: string): void {
    this.rows.delete(key);
  }

  /** Wszystkie zmiany w `mutation` albo żadna (jak transakcja IndexedDB). */
  atomically(mutation: () => void): void {
    const before = this.snapshot();
    try {
      mutation();
    } catch (error) {
      this.restore(before);
      throw error;
    }
  }

  snapshot(): Map<string, T> {
    return structuredClone(this.rows);
  }

  restore(snapshot: Map<string, T>): void {
    this.rows = snapshot;
  }

  private assertUnique(row: T): void {
    const key = this.primaryKey(row);
    for (const index of this.uniqueIndexes) {
      const value = index(row);
      for (const [otherKey, other] of this.rows) {
        if (otherKey !== key && index(other) === value) {
          throw new ConstraintError(`Naruszenie unikalnego indeksu: ${value}`);
        }
      }
    }
  }
}
