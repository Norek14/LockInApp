import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// GitHub Pages serwuje aplikację pod https://norek14.github.io/LockInApp/.
// Ta sama ścieżka w dev i preview, żeby zachowanie (i później zakres service workera) było identyczne.
export default defineConfig({
  base: '/LockInApp/',
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
