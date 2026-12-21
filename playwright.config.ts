import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const isCI = Boolean(process.env.CI);

/** E2E na WebKit (silnik Safari na iOS) przeciw zbudowanej aplikacji z service workerem. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // Lokalnie 7 WebKitów naraz potrafi zabraknąć pamięci („browser has been closed”).
  ...(!isCI && { workers: 3 }),
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${String(PORT)}/LockInApp/`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'iphone-webkit', use: { ...devices['iPhone 15'] } }],
  webServer: {
    // W CI `dist` jest już zbudowany w poprzednim kroku.
    command: `${isCI ? '' : 'npm run build && '}npx vite preview --port ${String(PORT)} --strictPort`,
    url: `http://localhost:${String(PORT)}/LockInApp/`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
