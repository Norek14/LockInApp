import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const framework = ['react', 'react-dom', 'react/*', 'react-dom/*', 'dexie', 'dexie-*'];

/** Zakaz importów „w górę” warstw: domain ← application ← infrastructure / ui / app. */
const layerRule = (layer, forbiddenLayers) => ({
  files: [`src/${layer}/**/*.{ts,tsx}`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: forbiddenLayers.flatMap((l) => [`**/${l}`, `**/${l}/**`]),
            message: `Warstwa "${layer}" nie może importować z wyższych warstw (${forbiddenLayers.join(', ')}).`,
          },
          {
            group: framework,
            message: `Warstwa "${layer}" musi być niezależna od frameworków (React, Dexie).`,
          },
        ],
      },
    ],
  },
});

export default defineConfig([
  globalIgnores(['dist', 'coverage', 'node_modules']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
    },
  },
  {
    files: ['**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  layerRule('domain', ['application', 'infrastructure', 'ui', 'app']),
  layerRule('application', ['infrastructure', 'ui', 'app']),
  prettier,
]);
