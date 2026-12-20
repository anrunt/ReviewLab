# 27: Prezentacja grafu zależności

Status: done

**Etap 5** — CLI lokalnego trackera

**What to build:** `pnpm tracker graph <feature>` prezentuje zależności wybranego projektu w terminalu do dalszego planowania.

**Blocked by:** [25 — Obliczanie dostępnych i zablokowanych zadań](25-gotowosc-zadan.md)

**[Historyjki ze specyfikacji](../spec.md)** — 53

## Kryteria akceptacji

- [x] Każdy węzeł zawiera numer, tytuł i status. Kierunek relacji między zadaniem a warunkiem jego rozpoczęcia jest opisany i jednoznaczny.
- [x] Widać zadania niezależne, wspólne zależności i kolejne możliwe grupy po ukończeniu poprzedników. Widok odróżnia przyszłe możliwości od bieżącego `ready`.
- [x] Wynik nie sugeruje braku konfliktów w kodzie na podstawie samego braku zależności. Błędne dane nie dają pozornie poprawnego planu.
- [x] Graf korzysta z tego samego odczytu i reguł gotowości co pozostałe komendy, bez zapisywania dodatkowej reprezentacji trackera.

## Dowód wykonania

Czytelny wynik tekstowy dla dwóch niezależnych zadań odblokowujących trzecie oraz dla niezależnego zadania oczekującego na człowieka.

## Comments

Zaimplementowano prezentację grafu zależności w `tools/tracker/graph.ts`, wyeksportowano wspólne rozwiązywanie zależności `resolveDependency` w `tools/tracker/readiness.ts` oraz dodano komendę `pnpm tracker graph <feature>` w `tools/tracker.ts`.

Decyzja projektowa: na prośbę użytkownika zrezygnowano z wyjścia `--json` dla komendy `graph` (wyjście JSON było nieczytelne i nieprzydatne); podanie `--json` do `pnpm tracker graph` zwraca jawny błąd i kod wyjścia `1`.

Dowód wykonania:
- **Rzeczywisty tracker (`.scratch/`)**:
  - `pnpm tracker graph sdlc-audit` rozdzieliło bieżące `[Ready now]` (`26`, `27`) od przyszłych fal `[Next: Wave 2..4]` (`28`, `29`, `30`), `[Non-agent / blocked by non-agent]` (`31–33` w `needs-triage`) i `[Done]`, z jawnym opisem kierunku (`prerequisite -> dependent`) oraz zastrzeżeniem o możliwych konfliktach w kodzie.
  - `pnpm tracker graph automatic-review` wyznaczyło `[Ready now]` (`04`) i fale `Wave 2`–`Wave 10` zgodnie ze wszystkimi zależnościami.
  - `pnpm tracker graph sdlc-audit --json` zakończyło się kodem wyjścia `1` i komunikatem na `stderr`.
- **Syntetyczny tracker (odizolowany katalog tymczasowy)**:
  - Dwa niezależne zadania `ready-for-agent` (`01`, `02`) w `[Ready now]` odblokowujące wspólne zadanie `03` w `[Next: Wave 2]`.
  - Niezależne zadanie `04` (`ready-for-human`) oraz zależne od niego `05` (`ready-for-agent`) w sekcji `[Non-agent / blocked by non-agent]` z jawnym `needs: 04 (ready-for-human)`.
  - Cykl zależności (`01 -> 02 -> 01`), zduplikowany numer, nieznany status i brakująca zależność (`99`) zakończyły się kodem wyjścia `1` z listą błędów na `stderr` i pustym `stdout`.
- **`pnpm check`**: `oxlint` (0 błędów, 0 ostrzeżeń), `tsc --noEmit` (0 błędów), `pnpm test` (47/47 zaliczonych).
