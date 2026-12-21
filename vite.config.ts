import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// GitHub Pages serwuje aplikację pod https://norek14.github.io/LockInApp/.
// Ta sama ścieżka w dev i preview, żeby zachowanie (i zakres service workera) było identyczne.
const BASE = '/LockInApp/';
const BRAND = '#059669';

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // `prompt`: nowa wersja czeka na zgodę użytkownika (baner „Dostępna aktualizacja”).
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'logo.svg'],
      manifest: {
        id: BASE,
        name: 'LockIn – kuchnia',
        short_name: 'LockIn',
        description: 'Spiżarnia, przepisy, plan tygodnia i lista zakupów — offline.',
        lang: 'pl',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0a0a0a',
        theme_color: BRAND,
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Precache całej aplikacji: po pierwszym uruchomieniu wszystko działa bez sieci.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    // Testy UI (user-event + jsdom) trwają 1–2 s same, ale przy równoległych workerach
    // potrafią przekroczyć domyślne 5 s.
    testTimeout: 15_000,
  },
});
