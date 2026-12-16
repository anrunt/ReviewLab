# 03: Rozszerzenie reguł Oxlint

Status: done

**Etap 1** — Statyczne zabezpieczenia jakości

**What to build:** `pnpm lint` odrzuca konkretne błędy sterowania przepływem, wyrażeń i deklaracji, zachowując pozostałe decyzje projektu o lintowaniu.

**Blocked by:** None (can start immediately)

**[Historyjki ze specyfikacji](../spec.md)** — 4

## Kryteria akceptacji

- [x] Na poziomie `error` działają `no-unreachable`, `no-duplicate-case`, `no-dupe-keys`, `no-unsafe-finally` i `no-async-promise-executor`.
- [x] Na poziomie `error` działają także `no-unsafe-optional-chaining`, `no-constant-binary-expression`, `no-cond-assign` i `no-self-assign`.
- [x] Kategoria `correctness` pozostaje wyłączona jako całość. `no-loss-of-precision` pozostaje nieaktywna, konfiguracja `anti-slop` i próg ostrzeżeń pozostają bez zmian.
- [x] Sprawdzenie repozytorium przechodzi bez wyciszeń i nowych wyjątków.

## Dowód wykonania

Lista dziewięciu reguł dodanych do efektywnej konfiguracji, wynik `pnpm lint` i diagnostyka dla kontrolowanego powtórzenia gałęzi `case`.

## Comments

[PR #6](https://github.com/anrunt/ReviewLab/pull/6) scalono z `feature/automatic-review`. Według opisu PR-a `oxlint --print-config` potwierdził poziom `error` dla wszystkich dziewięciu reguł wymienionych w kryteriach. `pnpm lint` przeszedł, a kontrolowane powtórzenie gałęzi `case` wywołało `no-duplicate-case` i kod wyjścia 1.
