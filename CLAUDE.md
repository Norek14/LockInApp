# LockIn — kuchenna PWA (offline, iPhone)

Źródło prawdy dla wymagań, modelu domeny i decyzji: `docs/backlog.md`.

## Stack

React 19 + TypeScript (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) + Vite,
Tailwind CSS v4, Vitest, ESLint (typescript-eslint strictTypeChecked) + Prettier, husky + lint-staged.
Planowane: Dexie 4 (IndexedDB), React Router (hash), Zod, vite-plugin-pwa, Playwright WebKit.

## Komendy

- `npm run dev` — serwer deweloperski pod http://localhost:5173/LockInApp/ (`base` = ścieżka Pages)
- `npm run lint` · `npm run typecheck` · `npm test` · `npm run build`
- `npm run format` — Prettier na całym repo

## Warstwy (Clean Architecture)

`src/domain` ← `src/application` ← `src/infrastructure` / `src/ui` ← `src/app`

- `domain`: encje, value objects, czyste funkcje (makro, lista zakupów). Zero React/Dexie/IO.
- `application`: use case'y, interfejsy repozytoriów, DTO. Importuje tylko `domain`.
- `infrastructure`: Dexie (schemat, migracje, repozytoria), import/eksport plików.
- `ui`: ekrany, komponenty, hooki `useLiveQuery`.
- `app`: kompozycja zależności, routing, PWA.
- Importy „w górę” blokuje ESLint (`no-restricted-imports` w `eslint.config.js`). Nie obchodź reguły.

## Konwencje domeny

- Ilości to **liczby całkowite w jednostce bazowej** produktu (g, ml, szt.) — nigdy float.
  Makro trzymamy na 100 g/100 ml.
- `id` = UUID v7; **`slug` = klucz naturalny importu** (wielokrotny import bez duplikatów).
- Spiżarnia = **ledger ruchów**: `stockMovements` tylko dopisywane, `pantryStock` aktualizowany
  w tej samej transakcji. Cofnięcie = ruch odwrotny w tym samym `batchId`, nigdy edycja/usuwanie.
- Błędy biznesowe: `Result<T, DomainError>` (`src/domain/shared`), nie wyjątki.
- Używane w historii przepisy/produkty archiwizujemy (`archivedAt`), nie usuwamy.
- Lista zakupów i makro są liczone w locie, nie zapisywane.

## Testy

- Logika domeny testowana jednostkowo obok kodu (`*.test.ts`), importy z `vitest` jawnie.
- Repozytoria w testach use case'ów: implementacje in-memory.

## Workflow

- **Jedna historyjka = jedna gałąź** od `main`: `feat/us-X.Y-krotki-opis`.
- Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).
- Przed commitem: lint, typecheck, test zielone (pre-commit uruchamia lint-staged).
- Zamknięcie historyjki: lokalny merge `--ff-only` do `main`, push dopiero po zgodzie.
- CI (`.github/workflows/ci.yml`): lint → typecheck → test → build; push do `main` = deploy na Pages.
- Nie rób `git push` bez wyraźnej zgody.
