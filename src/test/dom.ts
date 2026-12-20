// Import w testach UI (środowisko jsdom): matchery jest-dom + sprzątanie DOM po każdym teście.
import '@testing-library/jest-dom/vitest';
// useLiveQuery (Dexie liveQuery) wymaga globalnego indexedDB, także przy repozytoriach in-memory.
import 'fake-indexeddb/auto';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});
