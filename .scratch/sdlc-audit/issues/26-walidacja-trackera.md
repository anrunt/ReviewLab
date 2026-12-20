# 26: Walidacja lokalnego trackera

Status: done

**Etap 5** — CLI lokalnego trackera

**What to build:** `pnpm tracker validate` zgłasza niespójne dane zwykłych projektów w formie pozwalającej bezpośrednio odnaleźć i poprawić źródło błędu.

**Blocked by:** [04 — Wspólne polecenie sprawdzania projektu](04-wspolne-sprawdzenie.md), [25 — Obliczanie dostępnych i zablokowanych zadań](25-gotowosc-zadan.md)

**[Historyjki ze specyfikacji](../spec.md)** — 51, 52

## Kryteria akceptacji

- [x] Wykrywane są zduplikowane numery w jednej funkcjonalności, rozbieżność numeru z nagłówkiem, brak lub nieznany status, zależność od siebie i cykl pośredni.
- [x] Brak celu, uszkodzony odnośnik, niejednoznaczny identyfikator lub sprzeczność numeru z celem zależności dają błąd z identyfikatorem źródła. Diagnostyka cyklu wskazuje całą pętlę.
- [x] Akceptowane są istniejące statusy triage, `done`, deklaracja braku blokad, wielokrotne zależności i powtórzenie numeru między funkcjonalnościami. Projekty `/wayfinder` nie podlegają temu schematowi.
- [x] Komenda zwraca diagnostykę tekstową lub `--json` i niezerowy kod przy błędzie. *(Decyzja użytkownika: bez wpinania do `pnpm check` i CI, aby uniknąć blokowania commitów roboczymi zmianami w `.scratch/`.)*
- [x] Walidacja nie naprawia ani nie zapisuje plików. Przykłady wadliwych danych pozostają odizolowane od właściwego trackera.

## Dowód wykonania

Wynik dla rzeczywistego trackera oraz zestaw kontrolowanych błędów (w tym cykl pośredni) na odizolowanej kopii.

## Comments

Zaimplementowano walidację lokalnego trackera w trybie tylko do odczytu w `tools/tracker/validate.ts`, wyeksportowano `parseDependencyTarget` w `tools/tracker/reader.ts` oraz dodano podkomendę `pnpm tracker validate [--json]` w `tools/tracker.ts`.

Decyzja dot. zakresu (zatwierdzona przez użytkownika): komenda `pnpm tracker validate` pozostaje narzędziem uruchamianym na żądanie i przez skill `full-throttle`, bez dodawania do `pnpm check` w `package.json`, hooka pre-commit ani CI.

Dowód wykonania:
- **Rzeczywisty tracker (`.scratch/`)**:
  - `pnpm tracker validate` → kod wyjścia `0`, `Tracker is valid (2 features, 60 issues checked).`
  - `pnpm tracker validate --json` → kod wyjścia `0`, `{ "valid": true, "featuresChecked": 2, "issuesChecked": 60, "errors": [] }`.
- **Odizolowane dane syntetyczne (katalog tymczasowy w `/tmp`, usunięty po weryfikacji)**:
  - Zestaw poprawny (wszystkie statusy triage + `done`, powtórzone numery między funkcjonalnościami `alpha` i `beta`, deklaracje braku blokad, wielokrotne zależności, projekt `/wayfinder` z `map.md` wykluczony) → kod wyjścia `0`, identyczny SHA-256 drzewa `.scratch/` przed i po operacji.
  - Zestaw wadliwy (duplikat numeru `01`, rozbieżność i brak numeru w nagłówku, brak i nieznany status `Done`, niejednoznaczny cel, zależność od siebie, sprzeczność numeru etykiety z celem linku, uszkodzony odnośnik, brakujący numer/funkcjonalność/niezgodny slug oraz 3-węzłowy cykl `demo/03 -> demo/04 -> demo/05 -> demo/03` z ogonem `demo/06`) → kod wyjścia `1`, wykryto wszystkie 10 klas błędów wraz z pełną pętlą cyklu bez ogona, identyczny SHA-256 drzewa przed i po.
  - Nadmiarowy argument (`validate alpha`) → kod wyjścia `1` i komunikat użycia na `stderr`.
- **`pnpm check`**: `oxlint` (0 błędów, 0 ostrzeżeń na 33 plikach), `tsc --noEmit` (0 błędów), `pnpm test` (47/47 zaliczonych).
