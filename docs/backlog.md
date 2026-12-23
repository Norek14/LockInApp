# Product Backlog – Kuchnia PWA (MVP)

Dec 16, 2026 · @Norbert

## Wizja i zakres MVP

MVP to offline'owa PWA na iPhone'a, która trzyma stan spiżarni, przepisy z makro i plan tygodnia, a z nich liczy listę zakupów. Ma być gotowa do codziennego użycia od stycznia 2027; szkielet powstaje w przerwie świątecznej.

**Cel produktu:** skrócić planowanie i zakupy przy meal prepie do kilku minut tygodniowo, przy diecie ok. 2500 kcal i 190 g białka.

**Użytkownik:** jedna osoba (właściciel), jedno urządzenie (iPhone, Safari, PWA z ekranu głównego). Brak kont, logowania i synchronizacji.

**Pętla wartości MVP (3 wejścia, 1 wynik):**

1. *Kupione* – odhaczenie pozycji na liście zakupów zwiększa stan spiżarni.
2. *Ugotowałem / Zjadłem* – jedno kliknięcie na przepis zdejmuje składniki ze stanu.
3. *Korekta przed zakupami* – raz w tygodniu szybki przegląd 10–15 kluczowych produktów.
4. Wynik: lista zakupów = plan tygodnia × składniki − stan + produkty oznaczone „kończy się”, zaokrąglona do opakowań.

**Decyzje produktowe**

| Obszar | Decyzja |
| --- | --- |
| Platforma | PWA instalowana z Safari, bez Maca i bez kosztów |
| Zakres MVP | Kuchnia: produkty, przepisy, spiżarnia, gotowanie/zużycie, plan tygodnia, lista zakupów, kopie zapasowe |
| Dane startowe | Import z poprawionego arkusza (CSV/JSON) + ręczne dodawanie w formularzach |
| Planowanie | Porcje na tydzień (bez kalendarza dzień × posiłek) |
| Zużycie | Zdejmowane przy gotowaniu (meal prep) lub „zjadłem” dla posiłków robionych na bieżąco; nigdy per składnik po posiłku |
| Produkty „zawsze w domu” | Bez liczenia gramów, tylko przełącznik „kończy się” |
| Poza MVP (v2) | Import eksportu Fitatu, dziennik siłowni i progresji (rozpisany jako E10), skaner kodów (Open Food Facts), kalendarz posiłków, wykresy |

## Architektura i decyzje techniczne

Aplikacja to statyczna PWA (React + TypeScript) z danymi wyłącznie w IndexedDB na telefonie; serwer (GitHub Pages) tylko serwuje pliki. Każda decyzja ma jedno zdanie uzasadnienia.

| Obszar | Decyzja | Uzasadnienie |
| --- | --- | --- |
| Język i UI | TypeScript (strict) + React 19 + Vite | Największy ekosystem PWA i szybki build, a strict TS łapie błędy modelu domeny na etapie kompilacji. |
| Stylowanie | Tailwind CSS, własne komponenty mobile-first | Brak ciężkiej biblioteki UI, mały bundle i spójne odstępy bez pisania CSS. |
| Routing | React Router (hash routing) | Hash routing działa na GitHub Pages bez konfiguracji serwera i offline. |
| Baza lokalna | IndexedDB przez Dexie.js 4 | Typowane tabele, indeksy, transakcje i wersjonowane migracje schematu. |
| Stan aplikacji | Dane trwałe czytane reaktywnie (`useLiveQuery`), stan UI lokalnie w komponentach | Jedno źródło prawdy w bazie, bez globalnego store'a do synchronizowania (KISS). |
| Architektura | Clean Architecture: `domain` → `application` → `infrastructure` / `ui` | Logika (przeliczenia stanu, listy zakupów, makro) jest czysta i testowalna bez bazy i UI. |
| Dostęp do danych | Interfejsy repozytoriów w `application`, implementacje Dexie w `infrastructure` | Testy używają implementacji in-memory, a zmiana bazy nie dotyka logiki (DIP). |
| Ilości | Liczby całkowite w jednostce bazowej produktu (g, ml lub szt.) | Brak błędów zaokrągleń floating point przy sumowaniu stanu. |
| Stan spiżarni | Księga ruchów (ledger) + zmaterializowany stan aktualizowany w tej samej transakcji | Pełna historia i cofanie operacji, a odczyt stanu nadal jest szybki. |
| Identyfikatory | UUID v7 jako klucz + `slug` jako klucz naturalny do importu | UUID jest stabilny lokalnie, slug pozwala na wielokrotny import bez duplikatów. |
| Walidacja | Zod dla importu, formularzy i kopii zapasowych | Jeden schemat daje walidację w runtime i typy TS. |
| Obsługa błędów | `Result<T, DomainError>` w domenie i use case'ach, Error Boundary + toast w UI | Błędy biznesowe są jawne w typach, a nieoczekiwane nie wysypują całej aplikacji. |
| Offline | vite-plugin-pwa (Workbox), precache całej aplikacji | Po pierwszym uruchomieniu wszystko działa bez sieci. |
| Trwałość danych | `navigator.storage.persist()` + eksport kopii JSON z przypomnieniem | iOS może czyścić dane nieużywanych PWA, więc kopia jest obowiązkowa. |
| Testy | Vitest + fake-indexeddb (unit/integracyjne), Testing Library, Playwright WebKit (E2E) | WebKit odwzorowuje Safari na iOS, a logika domeny ma >90% pokrycia. |
| CI/CD | GitHub Actions: lint, typecheck, testy, build, deploy na GitHub Pages | Darmowe i automatyczne wdrożenie po merge do `main`. |
| Jakość kodu | ESLint + Prettier, Conventional Commits | Spójny styl i czytelna historia. |

**Struktura katalogów**

```
src/
  domain/          # encje, value objects, czyste funkcje (makro, lista zakupów)
  application/     # use case'y, interfejsy repozytoriów, DTO
  infrastructure/  # Dexie (schemat, migracje, repozytoria), import/eksport plików
  ui/              # ekrany, komponenty, hooki useLiveQuery
  app/             # kompozycja zależności, routing, PWA
```

## Model domeny i schemat bazy

Domena ma 9 tabel; stan spiżarni jest pochodną księgi ruchów, a lista zakupów i makro są liczone w locie, nie zapisywane. Wartości odżywcze trzymamy na 100 g (lub 100 ml) jednostki bazowej, ilości jako liczby całkowite.

| Tabela (Dexie) | Kluczowe pola | Indeksy | Uwagi |
| --- | --- | --- | --- |
| `products` | id, slug, name, category, baseUnit (g / ml / szt), gramsPerPiece?, kcal, protein, carbs, fat (na 100 g), packageSize, packageLabel, isStaple, archivedAt? | slug (unique), name, category | Na 100 g; dla szt. przelicznik `gramsPerPiece` do makro. |
| `recipes` | id, slug, name, category, taste, prepMinutes, fridgeDays?, freezable, equipment, instructions, archivedAt?, updatedAt | slug (unique), category, archivedAt | Makro nie jest zapisywane, liczy je domena. |
| `recipeIngredients` | id, recipeId, productId, quantity (na porcję, jednostka bazowa) | recipeId, productId, \[recipeId+productId\] (unique) | Jeden produkt raz w przepisie. |
| `pantryStock` | productId (PK), quantity, lowFlag, updatedAt | lowFlag | Stan zmaterializowany; `lowFlag` dla produktów „zawsze w domu”. |
| `stockMovements` | id, productId, delta, reason (PURCHASE / COOK / EAT / ADJUST / IMPORT), refId?, batchId, createdAt | productId, batchId, createdAt | Księga tylko do dopisywania; cofnięcie = ruch odwrotny w tym samym `batchId`. |
| `weekPlans` | id, weekStart (poniedziałek, ISO), updatedAt | weekStart (unique) | Jeden plan na tydzień. |
| `weekPlanItems` | id, weekPlanId, recipeId, portions, portionsDone | weekPlanId, \[weekPlanId+recipeId\] (unique) | `portionsDone` rośnie przy „ugotowałem”. |
| `shoppingChecks` | id, weekPlanId, productId, packages, checkedAt? | \[weekPlanId+productId\] (unique) | Odhaczenia listy; zakup tworzy ruch PURCHASE. |
| `settings` | key (PK), value | — | Cele makro, data ostatniej kopii, wersja importu. |

**Niezmienniki domeny**

- Stan produktu = suma `delta` jego ruchów; `pantryStock.quantity` zawsze się z nią zgadza (test właściwości).
- Stan może spaść poniżej zera tylko po potwierdzeniu i jest wtedy przycinany do 0 ruchem ADJUST (lodówka nie ma ujemnych jajek).
- Produkty `isStaple` nie mają liczonej ilości; do listy zakupów trafiają tylko z `lowFlag = true`.
- Przepis lub produkt użyty w historii nie jest usuwany, tylko archiwizowany.

**Kluczowe obliczenia (czyste funkcje w `domain`)**

- `recipeMacros(recipe, products)` → kcal, B, W, T na porcję.
- `weekMacros(plan)` → średnia dzienna = Σ(porcje × makro porcji) / 7, porównana z celami.
- `shoppingList(plan, stock, products)` → dla każdego produktu: potrzeba = Σ(porcje do ugotowania × ilość na porcję) − stan; jeśli > 0, liczba opakowań = ⌈potrzeba / packageSize⌉; plus produkty staple z `lowFlag`, pogrupowane wg kategorii (działu sklepu).

## Backlog

Backlog MVP ma 9 epików i 38 historyjek na 101 SP, z czego Must to 80 SP. Rola we wszystkich historyjkach to „użytkownik” (właściciel aplikacji). Story Pointy są w ciągu Fibonacciego (1, 2, 3, 5, 8, 13).

| Epik | Historyjki | SP razem | SP Must |
| --- | --- | --- | --- |
| E0 Technical Enablers | 6 | 17 | 17 |
| E1 Dane startowe i import | 4 | 15 | 13 |
| E2 Katalog produktów | 3 | 6 | 5 |
| E3 Przepisy | 5 | 13 | 11 |
| E4 Spiżarnia | 5 | 12 | 7 |
| E5 Gotowanie i zużycie | 4 | 12 | 7 |
| E6 Plan tygodnia i cele | 4 | 9 | 7 |
| E7 Lista zakupów | 4 | 11 | 8 |
| E8 Kopie zapasowe | 3 | 6 | 5 |
| E9 Wersja 2 (poza MVP) | 4 | — | — |
| E10 Siłownia (po MVP) | 10 | 31 | 24 |

### E0 Technical Enablers

Cel: działający, wdrożony szkielet PWA z bazą, testami i CI, zanim powstanie pierwsza funkcja.

#### US-0.1 Repozytorium i narzędzia

**Jako** użytkownik, **chcę** mieć projekt z gotowym środowiskiem, **aby** od pierwszego dnia pisać funkcje, a nie konfigurację.

**Priorytet:** Must · **SP:** 3

```gherkin
Given świeżo sklonowane repozytorium
When uruchamiam "npm ci && npm run dev"
Then aplikacja startuje lokalnie z pustym ekranem startowym
And "npm run lint", "npm run typecheck" i "npm test" kończą się bez błędów
```

- [ ] Vite + React + TypeScript (strict, `noUncheckedIndexedAccess`)
- [ ] Tailwind CSS, ESLint, Prettier, husky + lint-staged
- [ ] Struktura katalogów `domain / application / infrastructure / ui / app` + reguła ESLint zakazująca importów „w górę” warstw
- [ ] Vitest + przykładowy test domeny

#### US-0.2 CI/CD na GitHub Pages

**Jako** użytkownik, **chcę** żeby każdy merge do `main` sam się wdrażał, **aby** mieć nową wersję na telefonie bez ręcznej roboty.

**Priorytet:** Must · **SP:** 2

```gherkin
Given zmiana zmergowana do gałęzi main
When kończy się workflow GitHub Actions
Then lint, typecheck, testy i build przechodzą
And aplikacja jest dostępna pod adresem GitHub Pages przez HTTPS

Given test kończy się błędem
When workflow się wykonuje
Then deploy nie jest uruchamiany
```

- [ ] Workflow: install → lint → typecheck → test → build → deploy (`actions/deploy-pages`)
- [ ] Ustawienie `base` w Vite pod ścieżkę repozytorium

#### US-0.3 Instalacja PWA i działanie offline

**Jako** użytkownik, **chcę** dodać aplikację do ekranu głównego i używać jej bez internetu, **aby** działała w sklepie i w kuchni.

**Priorytet:** Must · **SP:** 3

```gherkin
Given aplikacja otwarta raz w Safari z internetem
When wybieram "Dołącz do ekranu początkowego"
Then aplikacja uruchamia się pełnoekranowo z własną ikoną i nazwą

Given zainstalowana aplikacja i tryb samolotowy
When uruchamiam aplikację
Then wszystkie ekrany działają, a dane się wczytują

Given nowa wersja wdrożona na serwerze
When otwieram aplikację z internetem
Then widzę komunikat "Dostępna aktualizacja" z przyciskiem odświeżenia
```

- [ ] vite-plugin-pwa: manifest, ikony (w tym `apple-touch-icon`), precache
- [ ] Strategia aktualizacji `prompt` + komponent banera
- [ ] Test E2E (Playwright WebKit) działania offline

#### US-0.4 Warstwa danych i migracje

**Jako** użytkownik, **chcę** żeby dane były bezpiecznie zapisywane i przenoszone między wersjami aplikacji, **aby** aktualizacja nigdy ich nie zniszczyła.

**Priorytet:** Must · **SP:** 5

```gherkin
Given baza w wersji schematu N z danymi
When uruchamiam aplikację ze schematem N+1
Then migracja wykonuje się automatycznie
And wszystkie wcześniejsze rekordy są dostępne

Given operacja zapisująca kilka tabel
When jeden z zapisów się nie powiedzie
Then żadna zmiana nie zostaje zapisana (transakcja)
```

- [ ] Schemat Dexie v1 wszystkich tabel z sekcji „Model domeny”
- [ ] Interfejsy repozytoriów w `application` + implementacje Dexie
- [ ] Implementacje in-memory do testów use case'ów
- [ ] Testy integracyjne repozytoriów na fake-indexeddb, test migracji v1 → v2 (szablon)

#### US-0.5 Szkielet nawigacji i obsługa błędów

**Jako** użytkownik, **chcę** dolny pasek z głównymi sekcjami, **aby** jednym kciukiem dotrzeć wszędzie.

**Priorytet:** Must · **SP:** 3

```gherkin
Given otwarta aplikacja
When dotykam zakładki na dolnym pasku
Then przechodzę do sekcji Plan, Spiżarnia, Przepisy, Zakupy lub Więcej

Given nieoczekiwany błąd w komponencie ekranu
When błąd występuje
Then widzę ekran "Coś poszło nie tak" z przyciskiem powrotu
And pozostałe zakładki działają
```

- [ ] Layout z bezpiecznymi marginesami iOS (`safe-area-inset`), tab bar
- [ ] Router z hash routingiem
- [ ] Error Boundary na ekran + globalny toast dla błędów domenowych

#### US-0.6 Trwałe przechowywanie danych

**Jako** użytkownik, **chcę** żeby system nie czyścił danych aplikacji, **aby** nie stracić spiżarni i przepisów.

**Priorytet:** Must · **SP:** 1

```gherkin
Given pierwsze uruchomienie aplikacji
When aplikacja startuje
Then prosi przeglądarkę o trwałe przechowywanie danych
And w ustawieniach widzę status "Trwałe" albo "Nietrwałe – rób kopie"
```

- [ ] `navigator.storage.persist()` i `persisted()` + status w ekranie Więcej

### E1 Dane startowe i import

Cel: 58 produktów i ok. 35 przepisów z poprawionego arkusza trafia do aplikacji w kilka minut, a ponowny import aktualizuje dane bez duplikatów.

#### US-1.1 Porządki w arkuszu i format importu

**Jako** użytkownik, **chcę** przejrzeć arkusz i ustalić stały format pliku, **aby** do aplikacji trafiły tylko przepisy, które naprawdę gotuję.

**Priorytet:** Must · **SP:** 2

```gherkin
Given arkusz "Meal prep – przepisy i zakupy"
When kończę przegląd przepisów i produktów
Then każdy wiersz ma unikalny slug i kompletne makro
And przepisy do usunięcia są usunięte lub oznaczone
And specyfikacja formatu (kolumny, typy, jednostki) jest w repozytorium jako docs/import-format.md
```

- [ ] Przegląd przepisów: usuń, zmień, dodaj nowe znalezione w święta
- [ ] Dodanie kolumn `slug`, `baseUnit`, `isStaple`, `gramsPerPiece` do zakładki Produkty
- [ ] Specyfikacja trzech plików CSV: `products.csv`, `recipes.csv`, `recipe_ingredients.csv` (eksport z zakładek arkusza)
- [ ] Przykładowe pliki testowe w `tests/fixtures`

#### US-1.2 Import z podglądem różnic

**Jako** użytkownik, **chcę** wczytać pliki z arkusza i przed zapisem zobaczyć, co się zmieni, **aby** świadomie aktualizować bazę.

**Priorytet:** Must · **SP:** 8

```gherkin
Given pusta baza
When wybieram trzy pliki CSV i potwierdzam import
Then powstają wszystkie produkty, przepisy i składniki z plików
And makro przepisów zgadza się z arkuszem z dokładnością do 1 kcal

Given baza z produktem o slugu "piers-z-kurczaka"
When importuję plik, w którym ten produkt ma inne kcal
Then podgląd pokazuje go w grupie "Zmienione" z wartością przed i po
And po potwierdzeniu produkt ma nowe kcal i to samo id

Given podgląd importu
When anuluję
Then baza pozostaje bez zmian
```

- [ ] Parser CSV (Papa Parse) + schematy Zod dla trzech plików
- [ ] Use case `PreviewImport`: diff po slugu → Nowe / Zmienione / Bez zmian / Do archiwizacji
- [ ] Use case `ApplyImport`: upsert w jednej transakcji
- [ ] UI: wybór plików, ekran podglądu z grupami i licznikami, przycisk "Importuj"
- [ ] Testy: diff (unit), pełny import na fake-indexeddb (integracyjny), import dwa razy z rzędu nie tworzy duplikatów

#### US-1.3 Raport błędów walidacji

**Jako** użytkownik, **chcę** zobaczyć dokładnie, które wiersze są błędne, **aby** szybko poprawić arkusz.

**Priorytet:** Must · **SP:** 3

```gherkin
Given plik, w którym składnik odwołuje się do nieistniejącego produktu
When uruchamiam podgląd importu
Then widzę błąd z nazwą pliku, numerem wiersza i powodem
And przycisk "Importuj" jest nieaktywny, dopóki są błędy krytyczne

Given produkt z ujemną wartością kcal
When uruchamiam podgląd importu
Then wiersz jest oznaczony jako błędny z komunikatem "kcal musi być ≥ 0"
```

- [ ] Mapowanie błędów Zod na czytelne komunikaty po polsku
- [ ] Walidacja referencji (składnik → produkt, składnik → przepis), duplikatów slugów, jednostek
- [ ] Lista błędów w UI z kopiowaniem do schowka

#### US-1.4 Archiwizacja przy ponownym imporcie

**Jako** użytkownik, **chcę** żeby przepisy usunięte z arkusza były archiwizowane, a nie kasowane, **aby** historia gotowania pozostała spójna.

**Priorytet:** Should · **SP:** 2

```gherkin
Given przepis istniejący w bazie i nieobecny w nowym pliku
When potwierdzam import
Then przepis dostaje datę archiwizacji i znika z list wyboru
And jego ruchy w historii stanu nadal wskazują nazwę przepisu

Given zarchiwizowany przepis obecny ponownie w pliku
When potwierdzam import
Then przepis jest przywrócony
```

- [ ] Grupa "Do archiwizacji" w podglądzie z możliwością odznaczenia
- [ ] Filtr `archivedAt == null` we wszystkich zapytaniach list

### E2 Katalog produktów

Cel: każdy produkt ma poprawne makro, jednostkę i opakowanie, bo od nich zależą przepisy i lista zakupów.

#### US-2.1 Lista i wyszukiwanie produktów

**Jako** użytkownik, **chcę** szybko znaleźć produkt po nazwie lub dziale, **aby** sprawdzić lub poprawić jego dane.

**Priorytet:** Must · **SP:** 2

```gherkin
Given 58 produktów w bazie
When wpisuję "skyr" w wyszukiwarkę
Then lista pokazuje tylko produkty zawierające "skyr" (bez względu na wielkość liter i polskie znaki)

Given lista produktów
When wybieram filtr działu "Nabiał i jajka"
Then widzę tylko produkty z tego działu, posortowane alfabetycznie
```

- [ ] Ekran listy z wyszukiwarką (normalizacja diakrytyków) i chipami działów
- [ ] Zapytanie Dexie po indeksie `category` + filtr w pamięci

#### US-2.2 Dodawanie i edycja produktu

**Jako** użytkownik, **chcę** dodać produkt z etykiety w 30 sekund, **aby** używać go w przepisach.

**Priorytet:** Must · **SP:** 3

```gherkin
Given formularz nowego produktu
When podaję nazwę, dział, jednostkę "g", makro na 100 g i opakowanie 450 g
Then produkt zapisuje się z unikalnym slugiem wygenerowanym z nazwy

Given formularz z jednostką "szt."
When nie podaję wagi sztuki
Then zapis jest zablokowany z komunikatem "Podaj wagę 1 szt. w gramach"

Given produkt użyty w przepisach
When zmieniam jego kcal
Then makro wszystkich tych przepisów przelicza się automatycznie
```

- [ ] Formularz (react-hook-form + Zod), klawiatura numeryczna (`inputmode=decimal`)
- [ ] Ostrzeżenie miękkie, gdy 4·B + 4·W + 9·T odbiega od kcal o więcej niż 15%
- [ ] Use case `SaveProduct` + testy walidacji

#### US-2.3 Archiwizacja produktu

**Jako** użytkownik, **chcę** ukryć produkt, którego już nie kupuję, **aby** nie zaśmiecał list.

**Priorytet:** Should · **SP:** 1

```gherkin
Given produkt użyty w aktywnym przepisie
When próbuję go zarchiwizować
Then widzę listę przepisów, które go używają, i archiwizacja jest zablokowana

Given produkt nieużywany w aktywnych przepisach
When archiwizuję go
Then znika z list i wyboru składników, a historia ruchów zostaje
```

- [ ] Use case `ArchiveProduct` z regułą blokady

### E3 Przepisy

Cel: baza przepisów z makro liczonym na żywo, łatwa do przeglądania na telefonie w kuchni.

#### US-3.1 Lista przepisów z filtrami

**Jako** użytkownik, **chcę** filtrować przepisy po kategorii, smaku, czasie i mrożeniu, **aby** szybko wybrać, co ugotować.

**Priorytet:** Must · **SP:** 3

```gherkin
Given lista przepisów
When wybieram filtry "Obiad" i "Do mrożenia"
Then widzę tylko obiady oznaczone jako nadające się do mrożenia
And każda karta pokazuje kcal i białko na porcję oraz czas przygotowania

Given lista przepisów
When sortuję po "Białko na 100 kcal"
Then przepisy są ułożone od najwyższej gęstości białka
```

- [ ] Ekran listy z kartami, chipy filtrów, sortowanie
- [ ] Funkcja domenowa `recipeMacros` + memoizacja makro dla listy
- [ ] Testy `recipeMacros` (g, szt. z `gramsPerPiece`, zaokrąglenia)

#### US-3.2 Szczegóły przepisu ze skalowaniem porcji

**Jako** użytkownik, **chcę** zobaczyć składniki przeliczone na liczbę porcji, którą gotuję, **aby** od razu odważyć ilości na meal prep.

**Priorytet:** Must · **SP:** 3

```gherkin
Given przepis "Butter chicken" na 1 porcję z 200 g kurczaka
When ustawiam 4 porcje
Then lista składników pokazuje 800 g kurczaka
And makro na porcję się nie zmienia, a sumaryczne kcal rośnie 4 razy

Given szczegóły przepisu
When ekran jest otwarty
Then ekran nie wygasa (Wake Lock), dopóki go nie zamknę
```

- [ ] Ekran szczegółów: makro, składniki ze stepperem porcji, instrukcja, sprzęt, dni w lodówce
- [ ] Screen Wake Lock API z łagodnym fallbackiem
- [ ] Przyciski akcji: "Ugotowałem" i "Zjadłem" (E5)

#### US-3.3 Dodawanie i edycja przepisu

**Jako** użytkownik, **chcę** stworzyć przepis, dobierając produkty z katalogu i widząc makro na żywo, **aby** budować bazę w trakcie świąt.

**Priorytet:** Must · **SP:** 5

```gherkin
Given formularz nowego przepisu
When dodaję składnik "Pierś z kurczaka" 200 g
Then podsumowanie makro na porcję aktualizuje się natychmiast

Given formularz przepisu
When próbuję dodać ten sam produkt drugi raz
Then widzę komunikat i ilości mogę zmienić w istniejącym wierszu

Given przepis bez składników
When próbuję zapisać
Then zapis jest zablokowany z komunikatem "Dodaj co najmniej jeden składnik"
```

- [ ] Formularz: nazwa, kategoria, smak, czas, dni w lodówce, mrożenie, sprzęt, instrukcja
- [ ] Picker produktu z wyszukiwarką + szybkie "Dodaj nowy produkt" bez wychodzenia z formularza
- [ ] Use case `SaveRecipe` (transakcja przepis + składniki), testy

#### US-3.4 Duplikowanie przepisu

**Jako** użytkownik, **chcę** skopiować przepis jako bazę dla wariantu, **aby** nie wpisywać składników od nowa.

**Priorytet:** Could · **SP:** 1

```gherkin
Given przepis "Burrito z kurczakiem"
When wybieram "Duplikuj"
Then powstaje przepis "Burrito z kurczakiem (kopia)" z tymi samymi składnikami i nowym slugiem
```

- [ ] Use case `DuplicateRecipe`

#### US-3.5 Archiwizacja przepisu

**Jako** użytkownik, **chcę** schować przepis, którego nie chcę już robić, **aby** nie pojawiał się w planie.

**Priorytet:** Should · **SP:** 1

```gherkin
Given przepis w bieżącym planie tygodnia
When archiwizuję go
Then widzę ostrzeżenie, a po potwierdzeniu znika z planu na kolejne tygodnie, ale nie z historii
```

- [ ] Use case `ArchiveRecipe`, widok "Archiwum" z przywracaniem

### E4 Spiżarnia

Cel: stan „mniej więcej trafny” przed zakupami przy minimum klikania.

#### US-4.1 Widok stanu spiżarni

**Jako** użytkownik, **chcę** zobaczyć, co mam w domu, pogrupowane według działów, **aby** wiedzieć, co kupić i co zużyć.

**Priorytet:** Must · **SP:** 3

```gherkin
Given produkty ze stanem w bazie
When otwieram zakładkę Spiżarnia
Then widzę produkty pogrupowane według działów z ilością w czytelnej jednostce (np. "1,2 kg", "6 szt.")
And produkty z zerowym stanem są ukryte za przełącznikiem "Pokaż puste"

Given produkt "zawsze w domu" z flagą "kończy się"
When przeglądam spiżarnię
Then produkt ma wyraźny znacznik "Kończy się"
```

- [ ] Ekran z sekcjami i wyszukiwarką, formatowanie ilości (g → kg, ml → l)
- [ ] Zapytanie łączące `pantryStock` z `products`

#### US-4.2 Ręczna korekta stanu

**Jako** użytkownik, **chcę** szybko poprawić ilość produktu, **aby** stan zgadzał się z lodówką.

**Priorytet:** Must · **SP:** 2

```gherkin
Given produkt "Jajka" ze stanem 6 szt.
When ustawiam stan na 10 szt.
Then stan wynosi 10 szt.
And w historii jest ruch ADJUST o +4

Given produkt na gramy
When używam przycisku "+1 opak."
Then stan rośnie o wielkość opakowania produktu
```

- [ ] Bottom sheet z polem ilości i przyciskami ±1 opak.
- [ ] Use case `AdjustStock` (ruch + aktualizacja stanu w jednej transakcji)
- [ ] Test własności: suma ruchów = stan po dowolnej sekwencji operacji

#### US-4.3 Produkty „zawsze w domu” i flaga „kończy się”

**Jako** użytkownik, **chcę** oznaczać przyprawy, olej i sosy jednym przełącznikiem, **aby** nie liczyć ich gramów, a mimo to pamiętać o zakupie.

**Priorytet:** Must · **SP:** 2

```gherkin
Given produkt oznaczony jako "zawsze w domu"
When ugotuję przepis, który go zawiera
Then jego stan się nie zmienia

Given produkt "zawsze w domu"
When włączam "Kończy się"
Then produkt pojawia się na liście zakupów
And po odhaczeniu "Kupione" flaga się wyłącza
```

- [ ] Pole `isStaple` w produkcie, `lowFlag` w stanie
- [ ] Pominięcie staple w use case'ach zużycia

#### US-4.4 Kontrola przed zakupami

**Jako** użytkownik, **chcę** w minutę potwierdzić stan kluczowych produktów, **aby** lista zakupów nie opierała się na rozjechanych danych.

**Priorytet:** Should · **SP:** 3

```gherkin
Given plan tygodnia z przepisami
When uruchamiam "Kontrola przed zakupami"
Then widzę tylko produkty potrzebne w planie, które nie są "zawsze w domu", jeden po drugim
And dla każdego wybieram "Zgadza się" albo wpisuję faktyczną ilość

Given zakończona kontrola
When przechodzę do listy zakupów
Then lista jest przeliczona na nowym stanie
And data ostatniej kontroli jest widoczna na liście
```

- [ ] Ekran typu "karty" z dużymi przyciskami (obsługa kciukiem)
- [ ] Korekty zapisywane jako ruchy ADJUST w jednym `batchId`

#### US-4.5 Historia ruchów produktu

**Jako** użytkownik, **chcę** zobaczyć, skąd wziął się stan produktu, **aby** znaleźć przyczynę rozjazdu.

**Priorytet:** Could · **SP:** 2

```gherkin
Given produkt z ruchami zakupu, gotowania i korekty
When otwieram jego historię
Then widzę ruchy od najnowszego z datą, powodem, przepisem i zmianą ilości
```

- [ ] Lista ruchów z paginacją po `createdAt`

### E5 Gotowanie i zużycie

Cel: jedno kliknięcie zamiast odhaczania składników.

#### US-5.1 „Ugotowałem N porcji”

**Jako** użytkownik, **chcę** jednym przyciskiem zaksięgować meal prep, **aby** składniki zeszły ze stanu, a plan pokazał postęp.

**Priorytet:** Must · **SP:** 5

```gherkin
Given przepis "Butter chicken" w planie (4 porcje) i 1000 g kurczaka w spiżarni
When wybieram "Ugotowałem" i potwierdzam 4 porcje
Then stan kurczaka wynosi 200 g
And w planie przepis ma 4 z 4 porcji ugotowanych
And wszystkie ruchy mają wspólny batchId i powód COOK

Given przepis z produktem "zawsze w domu"
When gotuję
Then ten produkt nie generuje ruchu
```

- [ ] Dialog z liczbą porcji (domyślnie: pozostałe w planie)
- [ ] Use case `CookRecipe`: ruchy, stan i `portionsDone` w jednej transakcji
- [ ] Testy jednostkowe (in-memory) i integracyjny (Dexie)

#### US-5.2 „Zjadłem” spoza planu

**Jako** użytkownik, **chcę** zaksięgować szybki posiłek robiony na bieżąco, np. omlet, **aby** stan uwzględniał też jedzenie spoza meal prepu.

**Priorytet:** Must · **SP:** 2

```gherkin
Given przepis "Omlet z szynką" spoza planu
When wybieram "Zjadłem" × 1
Then składniki schodzą ze stanu z powodem EAT
And plan tygodnia się nie zmienia
```

- [ ] Akcja "Zjadłem" na karcie i w szczegółach przepisu
- [ ] Use case `EatRecipe` korzystający z tej samej logiki co `CookRecipe` (DRY)

#### US-5.3 Cofnięcie ostatniej operacji

**Jako** użytkownik, **chcę** cofnąć błędne kliknięcie, **aby** nie poprawiać stanu ręcznie.

**Priorytet:** Should · **SP:** 3

```gherkin
Given właśnie zaksięgowane "Ugotowałem 4 porcje"
When dotykam "Cofnij" w powiadomieniu (do 10 s) lub w historii
Then powstają ruchy odwrotne z tym samym batchId
And stan i portionsDone wracają do wartości sprzed operacji
```

- [ ] Toast z akcją "Cofnij"
- [ ] Use case `RevertBatch` (idempotentny), testy

> **Zmiana po przeglądzie MVP (2026-12):** po „Ugotowałem” w planie zielony pasek zasłaniał ekran —
> teraz znika po 1 s i nie ma „Cofnij” (pomyłkę poprawia się korektą stanu). „Cofnij” zostaje dla
> „Zjadłem”, korekty stanu i archiwizacji. Use case `undoCook` zostaje w `application/cooking`.

#### US-5.4 Ostrzeżenie o brakach przed gotowaniem

**Jako** użytkownik, **chcę** wiedzieć przed gotowaniem, czego brakuje, **aby** nie odkryć tego w połowie przepisu.

**Priorytet:** Should · **SP:** 2

```gherkin
Given 300 g kurczaka w spiżarni i przepis wymagający 800 g na 4 porcje
When otwieram dialog "Ugotowałem"
Then widzę ostrzeżenie "Brakuje: Pierś z kurczaka 500 g"
And mogę mimo to potwierdzić (stan spada do 0, a różnica jest zapisana jako korekta)
```

- [ ] Funkcja domenowa `missingIngredients(recipe, portions, stock)`

### E6 Plan tygodnia i cele

Cel: plan w porcjach na tydzień jako jedno źródło dla listy zakupów i bilansu makro.

#### US-6.1 Plan tygodnia w porcjach

**Jako** użytkownik, **chcę** dodać przepisy z liczbą porcji na bieżący tydzień, **aby** zaplanować meal prep i zakupy.

**Priorytet:** Must · **SP:** 3

```gherkin
Given brak planu na bieżący tydzień
When otwieram zakładkę Plan
Then powstaje pusty plan dla tygodnia od poniedziałku

Given plan tygodnia
When dodaję "Butter chicken" i ustawiam 4 porcje
Then pozycja ma 4 porcje, 0 ugotowanych
And mogę zmienić liczbę porcji stepperem lub usunąć pozycję

Given plan tygodnia
When przechodzę strzałką do następnego tygodnia
Then widzę osobny plan dla tego tygodnia
```

- [ ] Ekran Plan: nagłówek z zakresem dat, pozycje pogrupowane wg kategorii, stepper porcji, pasek postępu ugotowanych
- [ ] Use case'y `GetOrCreateWeekPlan`, `SetPlanItemPortions`
- [ ] Funkcja `weekStart(date)` (poniedziałek, strefa Europe/Warsaw) + testy granic tygodnia i zmiany czasu

#### US-6.2 Bilans makro planu względem celu

**Jako** użytkownik, **chcę** widzieć średnie dzienne kcal i białko z planu obok celu, **aby** dopasować porcje, zanim pójdę na zakupy.

**Priorytet:** Must · **SP:** 3

```gherkin
Given plan z porcjami dającymi 16 170 kcal na tydzień i cel 2500 kcal
When otwieram plan
Then widzę średnią 2310 kcal na dzień i różnicę −190 kcal względem celu
And analogicznie dla białka, węgli i tłuszczu

Given plan z liczbą porcji mniejszą niż 7 × liczba posiłków dziennie
When otwieram plan
Then widzę podpowiedź "Brakuje ok. N posiłków do pełnego tygodnia"
```

- [ ] Funkcja domenowa `weekMacros(plan)` + testy
- [ ] Komponent paska makro (wartość / cel, kolor przy odchyleniu > 10%)

#### US-6.3 Ustawienia celów

**Jako** użytkownik, **chcę** ustawić dzienne cele kcal, białka i tłuszczu oraz liczbę posiłków, **aby** bilans planu miał punkt odniesienia.

**Priorytet:** Must · **SP:** 1

```gherkin
Given ekran Ustawienia
When wpisuję 2500 kcal, 190 g białka i 70 g tłuszczu
Then cel węglowodanów wylicza się automatycznie jako 278 g
And wartości zapisują się w settings
```

- [ ] Formularz celów z domyślnymi wartościami 2500 / 190 / 70 / 4 posiłki

#### US-6.4 Kopiowanie planu z poprzedniego tygodnia

**Jako** użytkownik, **chcę** skopiować zeszłotygodniowy plan, **aby** nie układać powtarzalnego tygodnia od zera.

**Priorytet:** Should · **SP:** 2

```gherkin
Given pusty plan bieżącego tygodnia i plan poprzedniego tygodnia z 8 pozycjami
When wybieram "Kopiuj poprzedni tydzień"
Then bieżący plan ma te same 8 pozycji z wyzerowaną liczbą ugotowanych porcji
And zarchiwizowane przepisy są pominięte z informacją
```

- [ ] Use case `CopyWeekPlan`

### E7 Lista zakupów

Cel: lista generowana automatycznie, ułożona po działach, którą odhaczasz w sklepie jedną ręką.

#### US-7.1 Generowanie listy zakupów

**Jako** użytkownik, **chcę** dostać listę zakupów policzoną z planu i stanu spiżarni, **aby** kupić dokładnie to, czego brakuje.

**Priorytet:** Must · **SP:** 5

```gherkin
Given plan z 4 porcjami butter chicken (200 g kurczaka na porcję) i 300 g kurczaka w spiżarni
When otwieram listę zakupów
Then widzę "Pierś z kurczaka – 1 opak. (~500 g), brakuje 500 g"

Given przepis z planu ugotowany już w całości
When otwieram listę zakupów
Then jego składniki nie są liczone ponownie

Given produkt "zawsze w domu" z flagą "kończy się"
When otwieram listę zakupów
Then produkt jest na liście w sekcji swojego działu

Given lista zakupów
When ją przeglądam
Then pozycje są pogrupowane według działów w kolejności: Mięso i ryby, Nabiał i jajka, Pieczywo, Warzywa i owoce, Mrożonki, Suche i puszki, Sosy i przyprawy
```

- [ ] Funkcja domenowa `shoppingList(plan, stock, products)` (porcje pozostałe = portions − portionsDone)
- [ ] Testy tabelaryczne: brak stanu, stan wystarczający, zaokrąglenie do opakowań, staple, sztuki
- [ ] Ekran listy z sekcjami, dużymi checkboxami i licznikiem "zostało N"

#### US-7.2 „Kupione” zwiększa stan

**Jako** użytkownik, **chcę** żeby odhaczenie pozycji w sklepie dodało produkt do spiżarni, **aby** nie wpisywać zakupów drugi raz.

**Priorytet:** Must · **SP:** 3

```gherkin
Given pozycja "Skyr naturalny – 2 opak. (450 g)"
When odhaczam ją jako kupioną
Then stan skyru rośnie o 900 g z powodem PURCHASE
And pozycja przesuwa się na dół sekcji jako odhaczona

Given odhaczona pozycja
When odznaczam ją
Then ruch zakupu jest cofnięty
```

- [ ] Use case `TogglePurchased` (zapis `shoppingChecks` + ruch w transakcji)
- [ ] Animacja przesunięcia odhaczonej pozycji, wibracja (Vibration API, jeśli dostępna)

#### US-7.3 Edycja pozycji listy

**Jako** użytkownik, **chcę** zmienić liczbę opakowań lub dodać produkt spoza planu, **aby** lista odpowiadała temu, co naprawdę kupuję.

**Priorytet:** Should · **SP:** 2

```gherkin
Given pozycja z 1 opakowaniem
When zmieniam liczbę na 2 i odhaczam
Then stan rośnie o 2 opakowania

Given lista zakupów
When dodaję ręcznie "Banan – 6 szt."
Then pozycja pojawia się w dziale Warzywa i owoce
```

- [ ] Override liczby opakowań w `shoppingChecks`, ręczne pozycje

#### US-7.4 Udostępnienie listy jako tekst

**Jako** użytkownik, **chcę** wysłać listę tekstem, **aby** przekazać ją komuś lub wkleić do zamówienia we Frisco.

**Priorytet:** Could · **SP:** 1

```gherkin
Given lista zakupów z nieodhaczonymi pozycjami
When wybieram "Udostępnij"
Then otwiera się systemowy arkusz udostępniania z tekstem pogrupowanym według działów
```

- [ ] Web Share API z fallbackiem do schowka

### E8 Kopie zapasowe

Cel: żaden reset Safari ani zmiana telefonu nie zabiera danych.

#### US-8.1 Eksport kopii zapasowej

**Jako** użytkownik, **chcę** jednym przyciskiem zapisać wszystkie dane do pliku, **aby** mieć kopię w iCloud Drive.

**Priorytet:** Must · **SP:** 2

```gherkin
Given dane w bazie
When wybieram "Eksportuj kopię"
Then pobiera się plik kuchnia-backup-RRRR-MM-DD.json ze wszystkimi tabelami i wersją schematu
And data ostatniej kopii zapisuje się w ustawieniach
```

- [ ] Use case `ExportBackup`, format z polem `schemaVersion`
- [ ] Pobranie przez Web Share API (zapis do Plików) z fallbackiem do pobrania

#### US-8.2 Przywracanie z kopii

**Jako** użytkownik, **chcę** odtworzyć dane z pliku kopii, **aby** odzyskać je po wyczyszczeniu Safari lub na nowym telefonie.

**Priorytet:** Must · **SP:** 3

```gherkin
Given poprawny plik kopii ze starszej wersji schematu
When wybieram "Przywróć" i potwierdzam nadpisanie
Then dane są zastąpione zawartością kopii i zmigrowane do bieżącej wersji

Given uszkodzony lub obcy plik JSON
When próbuję go przywrócić
Then widzę błąd walidacji, a bieżące dane pozostają nienaruszone
```

- [ ] Walidacja Zod całego pliku przed zapisem, zastąpienie danych w jednej transakcji
- [ ] Test: eksport → wyczyszczenie → import daje identyczne dane

#### US-8.3 Przypomnienie o kopii

**Jako** użytkownik, **chcę** dostać przypomnienie, gdy dawno nie robiłem kopii, **aby** nie zapomnieć o niej.

**Priorytet:** Should · **SP:** 1

```gherkin
Given ostatnia kopia starsza niż 7 dni
When otwieram aplikację
Then widzę baner "Zrób kopię zapasową" z przyciskiem eksportu, który mogę odłożyć na 3 dni
```

- [ ] Baner na ekranie Plan, logika odłożenia w settings

### E9 Wersja 2 (poza MVP)

Pozycje z priorytetem Won't (w tym wydaniu); rozpiszemy je po 2–3 tygodniach używania MVP. Dziennik siłowni i progresja mają już własny epik E10.

| Pozycja | Opis | MoSCoW (MVP) | Szacunek SP |
| --- | --- | --- | --- |
| Import eksportu Fitatu | Wczytanie pliku z eksportu Premium, mapowanie nazw na produkty, porównanie spożycia z celem (bez wpływu na stan) | Won't | 8 |
| Skaner kodów kreskowych | Open Food Facts przy dodawaniu produktu (wymaga sieci) | Won't | 8 |
| Kalendarz posiłków | Przypisanie porcji do dni i bilans dzienny (model gotowy na pole daty) | Won't | 8 |
| Wykresy | Wydatki na zakupy, makro tygodniowe, waga | Won't | 5 |

### E10 Siłownia

Cel: na siłowni od razu wiadomo, co i jakim ciężarem robić, także gdy maszyna z planu jest zajęta.

**Decyzje produktowe (2026-12-22)**

| Obszar | Decyzja |
| --- | --- |
| Aplikacja | Ta sama PWA, osobny moduł; przełącznik Kuchnia / Siłownia, każdy tryb ma własne zakładki |
| Plan | Stałe szablony treningów; ćwiczenie można zamienić na alternatywę tylko na dany trening |
| Pomiary | Wyłącznie ciężar × powtórzenia; bez masy ciała, obwodów i RPE |
| Dane startowe | Brak historii; użytkownik podaje listę ćwiczeń z ciężarami, które pamięta |
| Bark po kontuzji | Notatka przy ćwiczeniu, widoczna podczas treningu; aplikacja nie ocenia bezpieczeństwa ćwiczeń |
| Poza zakresem | Apple Watch, HealthKit, sygnał końca przerwy przy zablokowanym ekranie (PWA tego nie zapewnia) |

**Model danych (wersja 2 schematu)**

| Tabela | Kluczowe pola | Uwagi |
| --- | --- | --- |
| `exercises` | id, slug, name, muscle, pattern, weightStep, note?, archivedAt? | `pattern` (np. przyciąganie pionowe) łączy ćwiczenia, które mogą się zastępować |
| `workoutTemplates` | id, name, position, exercises\[\], archivedAt? | Np. „Dół A”; ćwiczenia w szablonie z celem (np. 3 × 8–12), kolejność = kolejność tablicy |
| `workouts` | id, templateId?, name, startedAt, finishedAt?, entries\[\] | `entries` to migawka szablonu z zamianami i kolejnością; najwyżej jeden trening niezakończony |
| `workoutSets` | id, workoutId, entryId, exerciseId, weight, reps, createdAt | `exerciseId` = ćwiczenie faktycznie wykonane, także po zamianie |

- Ciężar to **liczba całkowita w gramach** (22,5 kg = 22 500), nigdy float; w UI kilogramy z przecinkiem.
- Przy hantlach zapisujemy ciężar jednego hantla; 0 = masa własnego ciała.
- Podpowiedzi, rekordy i bilans partii są liczone w locie, nie zapisywane.
- Ciężary startowe to zwykły zakończony trening bez szablonu, więc nie wymagają osobnej logiki.

#### US-10.1 Dane treningowe i kopia zapasowa

**Jako** użytkownik, **chcę**, aby treningi były w tej samej bazie i kopii co kuchnia, **aby** nie pilnować dwóch kopii.

**Priorytet:** Must · **SP:** 3

```gherkin
Given aplikacja z danymi kuchni w wersji 1 schematu
When uruchamiam wersję z modułem siłowni
Then dane kuchni są bez zmian, a tabele treningowe istnieją

Given kopia zapasowa sprzed modułu siłowni
When ją przywracam
Then dane kuchni wracają, a tabele treningowe są puste
```

- [ ] Wersja 2 w `schemaVersions` + test migracji
- [ ] Porty, repozytoria (Dexie i in-memory), testy kontraktowe
- [ ] `BackupTables` i walidacja kopii rozszerzone o nowe tabele

#### US-10.2 Przełącznik Kuchnia / Siłownia

**Jako** użytkownik, **chcę** przełączać tryb jednym dotknięciem, **aby** na siłowni nie widzieć zakładek kuchni.

**Priorytet:** Must · **SP:** 3

```gherkin
Given tryb Kuchnia
When wybieram "Siłownia"
Then dolny pasek pokazuje zakładki Trening, Plan, Ćwiczenia i Więcej
And po ponownym uruchomieniu aplikacja otwiera się w ostatnim trybie
```

- [ ] Zakładki per tryb, zapamiętany tryb w `settings`

#### US-10.3 Katalog ćwiczeń

**Jako** użytkownik, **chcę** mieć listę swoich ćwiczeń i maszyn, **aby** układać z nich plan i alternatywy.

**Priorytet:** Must · **SP:** 3

```gherkin
Given pusty katalog
When dodaję "Lat pulldown" z partią "plecy", wzorcem "przyciąganie pionowe" i ciężarem 50 kg × 10
Then ćwiczenie jest na liście, a 50 kg × 10 jest jego ostatnim wynikiem
```

- [ ] Formularz: nazwa, partia, wzorzec ruchu, skok ciężaru, notatka (np. o barku), opcjonalny wynik startowy
- [ ] Wyszukiwanie i filtr partii, archiwizacja zamiast usuwania

#### US-10.4 Plan treningowy

**Jako** użytkownik, **chcę** mieć stały plan dla góry i dołu, **aby** nie układać treningu na miejscu.

**Priorytet:** Must · **SP:** 5

```gherkin
Given ćwiczenia w katalogu
When tworzę szablon "Dół A" z przysiadem 3 × 6–10 i uginaniem nóg 3 × 10–15
Then szablon ma dwa ćwiczenia w tej kolejności i można od niego zacząć trening

Given ukończony trening z szablonu
When zmieniam ten szablon
Then zapisany trening się nie zmienia
```

- [ ] Dodawanie, kolejność, liczba serii i zakres powtórzeń; archiwizacja szablonu

#### US-10.5 Zapis treningu

**Jako** użytkownik, **chcę** zapisywać serie kilkoma dotknięciami, **aby** telefon nie wybijał mnie z treningu.

**Priorytet:** Must · **SP:** 5

```gherkin
Given rozpoczęty trening "Dół A"
When przy przysiadzie zapisuję 80 kg × 8
Then seria jest od razu w bazie, a następna ma podpowiedziane 80 kg × 8

Given trening w toku
When zamykam aplikację i otwieram ją ponownie
Then wracam do tego samego treningu z zapisanymi seriami
```

- [ ] Duże przyciski ± (skok ciężaru z ćwiczenia), poprawianie i usuwanie serii w toku
- [ ] Ekran nie wygasa podczas treningu; następny szablon w kolejności podpowiadany na starcie
- [ ] Ćwiczenie spoza planu można dodać do trwającego treningu

#### US-10.6 Zamiana zajętej maszyny

**Jako** użytkownik, **chcę** szybko znaleźć alternatywę, **aby** tłok nie rozbijał planu.

**Priorytet:** Must · **SP:** 2

```gherkin
Given trening z "Lat pulldown" i zajęta maszyna
When wybieram "Zajęte" i alternatywę "Podciąganie z gumą"
Then serie zapisują się pod "Podciąganie z gumą" z jego własnym ostatnim wynikiem
And szablon nadal zawiera "Lat pulldown"

Given trening z zajętą maszyną
When wybieram "Zrób później"
Then ćwiczenie trafia na koniec bieżącego treningu
```

- [ ] Alternatywy: ten sam wzorzec ruchu, ostatnio używane na górze; dostęp do całego katalogu

#### US-10.7 Podpowiedź ciężaru

**Jako** użytkownik, **chcę** widzieć ostatni wynik i cel na dziś, **aby** wiedzieć, kiedy dołożyć.

**Priorytet:** Must · **SP:** 3

```gherkin
Given cel 3 × 8–12 i ostatnio 50 kg × 12, 12, 12
When otwieram ćwiczenie
Then widzę ostatni wynik i propozycję 52,5 kg × 8

Given cel 3 × 8–12 i ostatnio 50 kg × 12, 10, 9
When otwieram ćwiczenie
Then propozycja zostaje przy 50 kg
```

- [ ] Podwójna progresja jako czysta funkcja w `domain`; propozycję zawsze można zmienić
- [ ] Notatka ćwiczenia (np. o barku) widoczna obok propozycji

#### US-10.8 Historia i rekordy

**Jako** użytkownik, **chcę** zobaczyć dawne treningi i rekordy, **aby** wiedzieć, czy idę do przodu.

**Priorytet:** Should · **SP:** 3

```gherkin
Given kilka treningów z wyciskaniem
When otwieram to ćwiczenie
Then widzę serie od najnowszego treningu, największy ciężar i najlepszą liczbę powtórzeń przy danym ciężarze
```

- [ ] Lista treningów i historia ćwiczenia; poprawka pomyłki w zakończonym treningu

#### US-10.9 Bilans partii w tygodniu

**Jako** użytkownik, **chcę** widzieć liczbę serii na partię, **aby** nie zaniedbywać dołu.

**Priorytet:** Should · **SP:** 2

```gherkin
Given plan na tydzień i wykonane treningi
When otwieram bilans
Then dla każdej partii widzę serie wykonane i zaplanowane, a partie bez serii są wyróżnione
```

- [ ] Bilans także dla samego planu, zanim zacznę go używać

#### US-10.10 Wykres postępu

**Jako** użytkownik, **chcę** zobaczyć ciężary w czasie, **aby** szybko wychwycić zastój.

**Priorytet:** Could · **SP:** 2

```gherkin
Given co najmniej dwa treningi z ćwiczeniem
When otwieram jego historię
Then widzę wykres najcięższej serii z każdego treningu
```

#### US-10.11 Wczytanie planu z pliku

**Jako** użytkownik, **chcę** wczytać gotowy plan z pliku, **aby** nie przepisywać 20 ćwiczeń ręcznie.

**Priorytet:** Should · **SP:** 2

```gherkin
Given plik JSON z ćwiczeniami i treningami
When wybieram go na ekranie Plan i potwierdzam
Then ćwiczenia, ostatnie wyniki i treningi są w aplikacji, a wcześniejsze dane zostają

Given plan wczytany wcześniej
When wczytuję poprawiony plik
Then treningi o tej samej nazwie mają nowe ćwiczenia, a nic się nie dubluje
```

- [ ] Plik z danymi osobistymi nie trafia do repozytorium (jest publiczne)

#### US-10.12 Blokada dokładania ciężaru

**Jako** użytkownik po kontuzji, **chcę** wyłączyć dokładanie przy wybranym ćwiczeniu, **aby** aplikacja nie zachęcała do większego ciężaru bez zgody fizjoterapeuty.

**Priorytet:** Should · **SP:** 1

```gherkin
Given ćwiczenie z blokadą i ostatnio wszystkie serie na górze zakresu
When otwieram je w treningu
Then propozycja zostaje przy ostatnim ciężarze
```

#### US-10.13 Koszykówka i tlen

**Jako** użytkownik, **chcę** zapisać koszykówkę i trening tlenowy, **aby** widzieć cały tydzień w jednym miejscu.

**Priorytet:** Should · **SP:** 3

```gherkin
Given mecz albo spokojny rower
When podaję rodzaj, datę i czas
Then wpis jest w historii obok treningów, a minuty w bilansie tygodnia
```

**Kolejność:** (1) US-10.1–10.5, 19 SP — pierwszy trening zapisany w aplikacji; (2) US-10.6, 10.7, 5 SP — zamiany i progresja; (3) US-10.8–10.13, 13 SP.

## Rejestr ryzyk

Największe ryzyko to porzucenie aplikacji, gdy stan spiżarni rozjedzie się z rzeczywistością; drugie to utrata danych przez iOS.

| Ryzyko | Prawdopodobieństwo | Wpływ | Mitygacja |
| --- | --- | --- | --- |
| Rozjazd stanu spiżarni z rzeczywistością | Wysokie | Wysoki | Tylko 3 wejścia (kupione, ugotowałem/zjadłem, kontrola), staple bez gramów, US-4.4 przed zakupami |
| iOS czyści dane PWA lub Safari | Średnie | Krytyczny | `storage.persist()`, eksport JSON, przypomnienie co 7 dni (E8) |
| Ograniczenia PWA na iOS (brak HealthKit, widgetów, push w tle) | Pewne | Średni | Świadomie poza zakresem MVP; funkcje nie zależą od tych API |
| Rozrost zakresu i nieskończony MVP przed styczniem | Średnie | Wysoki | Twarde MoSCoW, E9 zamrożony do czasu 2–3 tygodni używania MVP |
| Błędy w danych z arkusza (makro, jednostki, slugi) | Średnie | Średni | US-1.1 przed importem, walidacja i raport błędów (US-1.3), ostrzeżenie o niespójnym makro (US-2.2) |
| Zmiany schematu bazy psują dane | Niskie | Krytyczny | Wersjonowane migracje Dexie, test migracji, kopia przed aktualizacją |
| Format eksportu Fitatu zmieni się lub jest niewygodny (v2) | Średnie | Niski | Import tylko do analizy, odporny parser, mapowanie nazw w tabeli |
| Niedokładne makro produktów (wartości szacunkowe) | Wysokie | Niski | Edycja produktu z etykiety, Fitatu pozostaje źródłem prawdy dla dziennego bilansu |

## Plan iteracji i Definition of Done

Must (80 SP) mieści się w trzech tygodniowych iteracjach tylko przy ok. 25–35 SP tygodniowo; minimum na start roku to iteracje 1 i 2, a lista zakupów dołącza w drugim tygodniu stycznia.

| Iteracja | Termin | Zakres | SP | Wynik do użycia |
| --- | --- | --- | --- | --- |
| 1. Szkielet i dane | 22–28 grudnia | US-0.1–0.6, US-1.1–1.3, US-2.1, US-2.2 | 35 | Zainstalowana PWA z zaimportowanymi produktami i przepisami |
| 2. Przepisy i plan | 29 grudnia – 4 stycznia | US-3.1–3.3, US-6.1–6.3, US-5.1, US-5.2, US-4.1, US-4.3 | 30 | Dodawanie przepisów, plan tygodnia z bilansem makro, „ugotowałem” |
| 3. Zakupy i bezpieczeństwo | 5–11 stycznia | US-7.1, US-7.2, US-4.2, US-8.1, US-8.2 | 15 | Pełna pętla: plan → lista → kupione → stan, kopie zapasowe |
| 4. Should | od 12 stycznia | US-1.4, US-2.3, US-3.5, US-4.4, US-5.3, US-5.4, US-6.4, US-7.3, US-8.3 | 17 | Wygoda i odporność na błędy |

Pozycje Could (US-3.4, US-4.5, US-7.4) wchodzą, gdy zostanie czas; E9 po przeglądzie po 2–3 tygodniach używania.

**Definition of Done (każda historyjka)**

- [ ] Wszystkie kryteria akceptacji spełnione i sprawdzone na iPhonie w zainstalowanej PWA
- [ ] Logika w `domain` / `application` pokryta testami jednostkowymi; zapisy do bazy pokryte testem integracyjnym
- [ ] Lint, typecheck i testy przechodzą w CI; brak `any` w nowym kodzie
- [ ] Zmiana schematu ma migrację i test migracji
- [ ] Działa offline (tryb samolotowy)
- [ ] Komunikaty i etykiety po polsku, elementy dotykowe min. 44 × 44 pt
- [ ] Wdrożone na GitHub Pages
