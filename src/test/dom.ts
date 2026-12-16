// Import w testach UI (środowisko jsdom): matchery jest-dom + sprzątanie DOM po każdym teście.
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});
