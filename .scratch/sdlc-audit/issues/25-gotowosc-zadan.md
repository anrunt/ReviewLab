# 25: Obliczanie dostępnych i zablokowanych zadań

Status: done

**Etap 5** — CLI lokalnego trackera

**What to build:** `pnpm tracker ready [feature]` i `pnpm tracker blocked [feature]` pokazują, co agent może zaplanować i które zależności pozostają niespełnione.

**Blocked by:** [24 — Automatyczne wykrywanie funkcjonalności i odczyt issues](24-odczyt-trackera.md)

**[Historyjki ze specyfikacji](../spec.md)** — 49, 50

## Kryteria akceptacji

- [x] Do `ready` trafia wyłącznie `ready-for-agent` ze wszystkimi bezpośrednimi zależnościami w stanie `done`. Status `done` jest używany w istniejącym trackerze jako potwierdzenie ukończenia.
- [x] `blocked` pokazuje zadania przeznaczone dla agenta z niespełnionymi zależnościami oraz ich numery, tytuły i statusy. `wontfix` nie spełnia zależności.
- [x] `needs-triage`, `needs-info`, `ready-for-human`, `wontfix` i `done` nie są pracą do pobrania. Etap nie dodaje domyślnej blokady.
- [x] Wynik tekstowy i `--json` są zgodne. Po zmianie statusu w danych kontrolnych następne wywołanie przelicza gotowość. Nierozpoznana zależność nie może dać fałszywego `ready`.

## Dowód wykonania

W syntetycznym projekcie zadanie zależne od dwóch innych pojawia się w `ready` dopiero po ukończeniu obu. Zmiana statusu tego samego numeru w innej funkcjonalności nie zmienia wyniku.

## Comments

Zaimplementowano obliczanie gotowości i blokad w `tools/tracker/readiness.ts` oraz komendy `pnpm tracker ready [feature] [--json]` i `pnpm tracker blocked [feature] [--json]` w `tools/tracker.ts`.

Dowód wykonania:
- **Rzeczywisty tracker (`.scratch/`)**:
  - `pnpm tracker ready` i `pnpm tracker ready --json` zwróciły wyłącznie `automatic-review/04` oraz `sdlc-audit/25` (przed zamknięciem 25).
  - `pnpm tracker blocked sdlc-audit` i `--json` zwróciły `26–30` z dokładnymi numerami, tytułami i statusami niespełnionych zależności; zadania `31–33` (`needs-triage`) zostały pominięte.
  - Błędne wywołania (`ready nonexistent`, `blocked ../package.json`, `ready sdlc-audit extra`) zakończyły się kodem wyjścia `1` i komunikatem na `stderr`.
- **Syntetyczny tracker (odizolowany katalog tymczasowy)**:
  - Zadanie `alpha/03` zależne od `01` i `02`: początkowo `ready=[01,02,04]`, `03` zablokowane przez `01` i `02`.
  - Zmiana `beta/01` i `beta/02` (te same numery w innej funkcjonalności) na `done` nie zmieniła wyniku w `alpha`.
  - Po zmianie `alpha/01` na `done` zadanie `03` pozostało w `blocked` (czekało na `02`).
  - Po zmianie `alpha/02` na `wontfix` zadanie `02` zniknęło z `ready`, a `03` pozostało w `blocked` z blokadą `02 [wontfix]`.
  - Dopiero po zmianie `alpha/02` na `done` (oba poprzedniki `done`) zadanie `03` pojawiło się w `ready` (`ready=[03,04]`).
  - Zadanie `04` z `Etap 3` bez zależności było `ready` mimo nieukończonych zadań z `Etap 1`; statusy `ready-for-human`, `needs-triage`, `needs-info`, `wontfix` i `done` nie pojawiły się ani w `ready`, ani w `blocked`.
  - Nierozpoznana zależność (`TBD`), link z błędnym slugiem (`01-nonexistent.md`), konflikt etykiety z celem (`[01 — Conflict](02-second.md)`), brakujący numer (`99`) i zduplikowany numer celu (`05`, mimo statusu `done` w obu plikach) trafiły do `blocked` z jawnym powodem (`unresolved` / `missing` / `ambiguous`).
  - Funkcjonalność bez gotowych zadań zwróciła kod wyjścia `0`, `(none)` w tekście i `"issues": []` w `--json`.
- **`pnpm check`**: `oxlint` (0 błędów, 0 ostrzeżeń na 32 plikach), `tsc --noEmit` (0 błędów), `pnpm test` (47/47 zaliczonych).
