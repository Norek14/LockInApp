// Import w testach UI (środowisko jsdom): matchery jest-dom + sprzątanie DOM po każdym teście.
import '@testing-library/jest-dom/vitest';
// useLiveQuery (Dexie liveQuery) wymaga globalnego indexedDB, także przy repozytoriach in-memory.
import 'fake-indexeddb/auto';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// Domyślna 1 s na `findBy*`/`waitFor` bywa za mała, gdy pełny zestaw mieli pliki równolegle
// (losowe porażki ekranów na live query). Test i tak kończy się, gdy tylko warunek jest spełniony.
configure({ asyncUtilTimeout: 3000 });

afterEach(() => {
  cleanup();
});
