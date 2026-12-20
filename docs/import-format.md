# Format importu danych (US-1.1)

Specyfikacja plików, z których aplikacja importuje katalog produktów i przepisy (US-1.2, US-1.3, US-1.4).
Źródłem danych jest arkusz „Meal prep – przepisy i zakupy”; pliki w `tests/fixtures/` to aktualny eksport tego arkusza.

## 1. Zestaw plików

Import przyjmuje **trzy pliki CSV naraz**. Brak któregokolwiek = błąd krytyczny.

| Plik | Zawartość | Klucz |
| --- | --- | --- |
| `products.csv` | katalog produktów z makro na 100 g/ml i opakowaniem | `slug` |
| `recipes.csv` | przepisy (metadane, bez składników) | `slug` |
| `recipe_ingredients.csv` | składniki przepisów, ilość na **1 porcję** | (`recipe_slug`, `product_slug`) |

Dodatkowo `tests/fixtures/expected_macros.csv` zawiera oczekiwane makro na porcję każdego przepisu (do testów, nie jest importowany).

## 2. Zasady ogólne

- Kodowanie **UTF-8** (z BOM lub bez – parser musi obsłużyć oba), końce linii LF lub CRLF.
- Separator **przecinek**, cudzysłów `"` zgodnie z RFC 4180 (pola z przecinkiem, cudzysłowem lub nową linią są cytowane, `"` w polu zapisane jako `""`).
- **Pierwszy wiersz to nagłówek** z nazwami kolumn dokładnie jak w tabelach poniżej. Kolejność kolumn może być dowolna (mapowanie po nazwie), nieznane kolumny są ignorowane z ostrzeżeniem.
- Liczby z **kropką dziesiętną** (`12.5`), bez separatorów tysięcy i jednostek.
- Wartości logiczne: `true` / `false` (bez rozróżniania wielkości liter).
- Puste pole = brak wartości (`null`). Białe znaki na początku i końcu pól są obcinane.
- Puste wiersze są pomijane.

### Slug

- Format: `^[a-z0-9]+(-[a-z0-9]+)*$`, maks. 80 znaków.
- Unikalny w obrębie pliku (produkty i przepisy mają osobne przestrzenie nazw).
- Generowany z nazwy: małe litery → transliteracja polskich znaków (`ą→a, ć→c, ę→e, ł→l, ń→n, ó→o, ś→s, ź→z, ż→z`) → `&` na `and`, `%` usunięty → każdy ciąg znaków spoza `[a-z0-9]` zamieniony na `-` → obcięcie `-` z brzegów.
  Przykład: `Mleko 2%` → `mleko-2`, `Jajka po turecku (çılbır)` → `jajka-po-turecku-cilbir`.
- **Slug jest stały.** Zmiana nazwy produktu/przepisu nie zmienia sluga; zmiana sluga oznacza nowy rekord.

## 3. `products.csv`

| Kolumna | Typ | Wymagana | Reguły |
| --- | --- | --- | --- |
| `slug` | string | tak | patrz „Slug” |
| `name` | string | tak | 1–120 znaków, nazwa wyświetlana |
| `category` | enum | tak | `meat_fish`, `dairy_eggs`, `bakery`, `produce`, `frozen`, `dry_canned`, `sauces_spices` |
| `base_unit` | enum | tak | `g`, `ml`, `szt` – jednostka, w której liczone są stan, ilości w przepisach i opakowanie |
| `grams_per_piece` | liczba > 0 | tylko dla `szt` | waga 1 sztuki w gramach; dla `g`/`ml` musi być puste |
| `kcal_per_100` | liczba ≥ 0 | tak | na 100 g (dla `g` i `szt`) lub 100 ml (dla `ml`) |
| `protein_per_100` | liczba ≥ 0 | tak | j.w., gramy |
| `carbs_per_100` | liczba ≥ 0 | tak | j.w., gramy (węglowodany przyswajalne) |
| `fat_per_100` | liczba ≥ 0 | tak | j.w., gramy |
| `package_size` | liczba całkowita > 0 | tak | wielkość opakowania w `base_unit` (np. 450 dla skyru, 55 dla 1 jajka) |
| `package_label` | string | nie | opis do listy zakupów, np. `kubek 450 g` |
| `is_staple` | bool | tak | `true` = produkt „zawsze w domu” (stan nie jest liczony, na listę zakupów trafia tylko z flagą „kończy się”) |

Reguły dodatkowe:

- `protein + carbs + fat ≤ 100` (na 100 jednostek) – inaczej błąd.
- Ostrzeżenie (nie błąd), gdy `4·protein + 4·carbs + 9·fat` odbiega od `kcal_per_100` o więcej niż 15%.
- Makro dla `szt`: wartości odżywcze nadal na 100 g; makro 1 sztuki = `grams_per_piece / 100 × wartość`.

Przykład:

```csv
slug,name,category,base_unit,grams_per_piece,kcal_per_100,protein_per_100,carbs_per_100,fat_per_100,package_size,package_label,is_staple
skyr-naturalny,Skyr naturalny,dairy_eggs,g,,63,11,4,0.2,450,kubek 450 g,false
mleko-2,Mleko 2%,dairy_eggs,ml,,50,3.3,4.8,2,1000,karton 1 l,false
oliwa-olej,Oliwa / olej,dry_canned,g,,884,0,0,100,500,butelka 500 ml,true
```

## 4. `recipes.csv`

| Kolumna | Typ | Wymagana | Reguły |
| --- | --- | --- | --- |
| `slug` | string | tak | patrz „Slug” |
| `name` | string | tak | 1–120 znaków |
| `category` | enum | tak | `breakfast`, `lunch`, `dinner`, `snack` |
| `taste` | enum | tak | `sweet`, `savory` |
| `prep_minutes` | liczba całkowita ≥ 0 | tak | czas przygotowania |
| `fridge_days` | liczba całkowita ≥ 1 | nie | ile dni wytrzymuje w lodówce; puste = jeść od razu |
| `freezable` | bool | tak | czy nadaje się do mrożenia |
| `equipment` | lista | nie | etykiety rozdzielone `;`, np. `Patelnia;blender` (normalizacja: trim, pierwsza litera wielka, bez duplikatów) |
| `instructions` | string | nie | tekst wieloliniowy dozwolony (w cudzysłowie), maks. 4000 znaków |

Makro przepisu **nie jest importowane** – aplikacja liczy je z `recipe_ingredients.csv` i `products.csv`.

## 5. `recipe_ingredients.csv`

| Kolumna | Typ | Wymagana | Reguły |
| --- | --- | --- | --- |
| `recipe_slug` | string | tak | musi istnieć w `recipes.csv` |
| `product_slug` | string | tak | musi istnieć w `products.csv` |
| `quantity` | liczba całkowita > 0 | tak | ilość na **1 porcję** w `base_unit` produktu (g, ml lub szt) |

Reguły dodatkowe:

- Para (`recipe_slug`, `product_slug`) jest unikalna – ten sam produkt najwyżej raz w przepisie.
- Każdy przepis musi mieć co najmniej jeden składnik.
- Produkty nieużywane w żadnym przepisie są dozwolone.

## 6. Obliczanie makro (referencja dla testów)

```
makro_porcji(przepis) = Σ po składnikach ( quantity_w_gramach / 100 × wartość_per_100 )
quantity_w_gramach   = quantity                      dla g i ml
                     = quantity × grams_per_piece    dla szt
```

Wynik zaokrąglany do liczby całkowitej dopiero na końcu (wyświetlanie). Test akceptacyjny US-1.2: makro każdego przepisu po imporcie fixture'ów zgadza się z `expected_macros.csv` z tolerancją **±1** (kcal i każdy makroskładnik).

## 7. Semantyka importu (upsert po slugu)

Import zawsze przechodzi przez **podgląd** (`PreviewImport`) i dopiero po potwierdzeniu jest zapisywany (`ApplyImport`) w **jednej transakcji**.

| Sytuacja | Grupa w podglądzie | Efekt po zatwierdzeniu |
| --- | --- | --- |
| slug nie istnieje w bazie | Nowe | insert (nowe UUID) |
| slug istnieje, któreś pole różne | Zmienione (diff pole: przed → po) | update, **to samo UUID** |
| slug istnieje, wszystko równe | Bez zmian | nic |
| rekord w bazie (aktywny), brak w pliku | Do archiwizacji (domyślnie zaznaczone, można odznaczyć) | `archivedAt = now` |
| rekord zarchiwizowany, obecny w pliku | Do przywrócenia | `archivedAt = null` + ewentualny update |

- Składniki przepisu porównywane są jako zbiór par (produkt, ilość); każda różnica = przepis „Zmieniony”, zapis zastępuje cały zestaw składników.
- Archiwizacja produktu jest zablokowana, jeśli używa go aktywny przepis po imporcie (błąd krytyczny w podglądzie).
- Import nie dotyka: stanu spiżarni, ruchów magazynowych, planów tygodnia, ustawień.
- Ponowny import tych samych plików = wszystko w grupie „Bez zmian”, zero zapisów (idempotencja).

## 8. Walidacja i raport błędów (US-1.3)

Każdy problem raportowany jest jako: `plik`, `wiersz` (numer linii w pliku, nagłówek = 1), `kolumna` (jeśli dotyczy), `poziom`, `komunikat` po polsku.

| Poziom | Przykłady | Skutek |
| --- | --- | --- |
| Krytyczny | brak pliku lub wymaganej kolumny; zły typ/enum; ujemna liczba; duplikat sluga; składnik wskazuje nieistniejący przepis/produkt; przepis bez składników; `grams_per_piece` brak przy `szt`; makro > 100 g na 100 g | przycisk „Importuj” nieaktywny |
| Ostrzeżenie | niespójne kcal vs makro (>15%); nieznana kolumna; pusty `package_label`; produkt nieużywany | import możliwy |

Przykładowe komunikaty:

- `products.csv, wiersz 14, kcal_per_100: kcal musi być ≥ 0`
- `recipe_ingredients.csv, wiersz 87: produkt "piers-kurczaka" nie istnieje w products.csv`
- `recipes.csv, wiersz 5, slug: duplikat sluga "placuszki-twarogowe" (także wiersz 3)`

## 9. Zawartość fixture'ów (stan na 20.12.2026)

| Plik | Wiersze danych |
| --- | --- |
| `products.csv` | 68 |
| `recipes.csv` | 41 |
| `recipe_ingredients.csv` | 214 |
| `expected_macros.csv` | 41 |

Wszystkie produkty w fixture'ach mają `base_unit` `g` lub `ml`; obsługa `szt` jest wymagana przez specyfikację i musi mieć własne testy jednostkowe (np. syntetyczny produkt „Tortilla” 62 g/szt.).
