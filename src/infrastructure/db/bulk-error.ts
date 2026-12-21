import Dexie from 'dexie';

/** Operacje bulk zgłaszają BulkError; porty obiecują ConstraintError jak pojedynczy zapis. */
export function unwrapBulkError(error: unknown): never {
  if (error instanceof Dexie.BulkError) {
    const [first] = Object.values(error.failuresByPos);
    throw first ?? error;
  }
  throw error;
}
