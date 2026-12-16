import { v7 as uuidv7 } from 'uuid';
import type { Clock, IdGenerator } from '../application/ports';

export const uuidV7Generator: IdGenerator = { next: () => uuidv7() };

export const systemClock: Clock = { now: () => Date.now() };
