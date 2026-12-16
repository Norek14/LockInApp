/**
 * Wykonuje operację atomowo: albo wszystkie zapisy repozytoriów wewnątrz `work` się utrwalą,
 * albo żaden (gdy `work` rzuci wyjątek lub odrzuci promise).
 *
 * Wewnątrz `work` czekaj (`await`) wyłącznie na wywołania repozytoriów — inne asynchroniczne
 * operacje (fetch, setTimeout) zamykają transakcję IndexedDB przed czasem.
 */
export interface UnitOfWork {
  run<T>(work: () => Promise<T>): Promise<T>;
}
