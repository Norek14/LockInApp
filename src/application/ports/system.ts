import type { Id, Timestamp } from '../../domain/model';

export interface IdGenerator {
  /** Nowy UUID v7. */
  next(): Id;
}

export interface Clock {
  now(): Timestamp;
}
