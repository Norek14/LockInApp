# LockIn — kuchenna PWA (offline, iPhone)

Źródło prawdy dla wymagań, modelu domeny i decyzji: `docs/backlog.md`.

## Stack

React 19 + TypeScript (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) + Vite,
Tailwind CSS v4, Vitest, ESLint (typescript-eslint strictTypeChecked) + Prettier, husky + lint-staged.
Dexie 4 (IndexedDB), uuid v7, React Router 7 (hash), lucide-react, vite-plugin-pwa (Workbox), Playwright WebKit, Zod 4, Papa Parse.

## Komendy

- `npm run dev` — serwer deweloperski pod http://localhost:5173/LockInApp/ (`base` = ścieżka Pages)
- `npm run lint` · `npm run typecheck` · `npm test` · `npm run build`
- `npm run test:e2e` — Playwright WebKit (iPhone) na zbudowanej aplikacji, m.in. offline
- `npm run format` — Prettier na całym repo

## Warstwy (Clean Architecture)

`src/domain` ← `src/application` ← `src/infrastructure` / `src/ui` ← `src/app`

- `domain`: encje, value objects, czyste funkcje (makro, lista zakupów). Zero React/Dexie/IO.
- `application`: use case'y, interfejsy repozytoriów, DTO. Importuje tylko `domain`.
- `infrastructure`: Dexie (schemat, migracje, repozytoria), import/eksport plików.
- `ui`: ekrany, komponenty, hooki `useLiveQuery`. Serwisy z `useServices()`, błędy domenowe przez
  `useToast().showError`. Zakładki w `ui/navigation/tabs.ts`; każdy ekran ma własny `errorElement`.
- Formularze: react-hook-form + `zodResolver`; schemat Zod w `application` (pola tekstowe, przecinek
  dziesiętny), ten sam waliduje use case (np. `products/product-form.ts` + `saveProduct`).
- `app`: kompozycja zależności, routing, PWA.
- Importy „w górę” blokuje ESLint (`no-restricted-imports` w `eslint.config.js`). Nie obchodź reguły.

## Konwencje domeny

- Ilości to **liczby całkowite w jednostce bazowej** produktu (g, ml, szt.) — nigdy float.
  Makro trzymamy na 100 g/100 ml.
- `id` = UUID v7; **`slug` = klucz naturalny importu** (wielokrotny import bez duplikatów).
- Spiżarnia = **ledger ruchów**: `stockMovements` tylko dopisywane, `pantryStock` aktualizowany
  w tej samej transakcji. Cofnięcie = ruch odwrotny w tym samym `batchId`, nigdy edycja/usuwanie.
  Ruchy zapisuj przez `postStockChanges` (`application/pantry/stock-ledger.ts`) w `unitOfWork.run`.
- Błędy biznesowe: `Result<T, DomainError>` (`src/domain/shared`), nie wyjątki.
- Używane w historii przepisy/produkty archiwizujemy (`archivedAt`), nie usuwamy.
- Lista zakupów i makro są liczone w locie, nie zapisywane.

## Siłownia (epik E10)

- Ciężar = **liczba całkowita w gramach** (`domain/weight.ts`), hantle = ciężar jednego, 0 = masa ciała.
- Ćwiczenia szablonu i treningu są tablicami w rekordzie; `Workout.entries` to migawka planu, więc edycja
  szablonu nie zmienia zapisanych treningów. Najwyżej jeden trening bez `finishedAt`.
- `WorkoutSet.exerciseId` = ćwiczenie faktycznie wykonane. Podpowiedzi, rekordy i bilans
  partii liczymy w locie. „Wynik startowy” (`isStartResult`) liczy się do rekordów, ale nie jest treningiem.
- Koszykówka i tlen to osobna tabela `activities` (data kalendarzowa + minuty), nie `Workout`.
- Tryb Kuchnia/Siłownia: `MODE_TABS` i `modeOfPath` w `ui/navigation/tabs.ts`; „Więcej” jest wspólne.

## Warstwa danych

- Porty: `src/application/ports` (repozytoria, `UnitOfWork`, `IdGenerator`, `Clock`, `StoragePersistence`, `AppEnvironment`). Dexie: `src/infrastructure/db`.
- Zapisy do kilku tabel zawsze w `unitOfWork.run`; w środku `await` tylko na repozytoriach.
- Zmiana schematu = nowa pozycja w `schemaVersions` (`schema.ts`) + test wg szablonu `migrations.test.ts`.
  Istniejących wersji nie edytujemy.
- Kopie zapasowe: port `BackupStore` (`readAll` / `migrate` / `replaceAll`). Nowa tabela = dopisz ją do
  `BackupTables` (`ports/backup.ts`), obu implementacji i schematu walidacji kopii.

## Import z arkusza

- Kontrakt: `docs/import-format.md` (trzymać się dokładnie), fixture'y: `tests/fixtures/*.csv`.
- `src/application/import`: `validateImportFiles` (Zod) → `previewImport` (diff po slugu) → `applyImport` (1 transakcja).
- Komunikaty błędów: `plik, wiersz N, kolumna: powód` po polsku; zapisy zbiorcze (`saveMany`), nie pętla `save`.

## Testy

- Logika domeny testowana jednostkowo obok kodu (`*.test.ts`), importy z `vitest` jawnie.
- Testy UI: `// @vitest-environment jsdom` w 1. linii + `import '../../test/dom'` (Testing Library;
  ładuje też `fake-indexeddb/auto`, bez którego `useLiveQuery` z dexie-react-hooks nie rusza).
- Use case'y testujemy na `createInMemoryRepositories()`, komponenty na `createTestServices()` (`src/application/testing`).
  Ekran, który ma się odświeżyć po zapisie bez nawigacji (`useLiveQuery`), testujemy na
  `createDexieTestServices()` (`src/test/dexie-services.ts`) — live query widzi tylko zmiany w Dexie.
- Nowa metoda repozytorium = test w `repository-contract.ts` (biegnie na in-memory i Dexie).

## Workflow

- **Jedna historyjka = jedna gałąź** od `main`: `feat/us-X.Y-krotki-opis`.
- Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).
- Przed commitem: lint, typecheck, test zielone (pre-commit uruchamia lint-staged).
- Zamknięcie historyjki: lokalny merge `--ff-only` do `main`, push dopiero po zgodzie.
- CI (`.github/workflows/ci.yml`): lint → typecheck → test → build → e2e; push do `main` = deploy.
- PWA: `registerType: prompt` (baner aktualizacji). Ikony z `public/logo.svg`: `npx pwa-assets-generator`.
- Nie rób `git push` bez wyraźnej zgody.
