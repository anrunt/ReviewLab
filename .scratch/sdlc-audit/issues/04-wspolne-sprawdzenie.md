# 04: Wspólne polecenie sprawdzania projektu

Status: done

**Etap 1** — Statyczne zabezpieczenia jakości

**What to build:** `pnpm test` uruchamia istniejący zestaw testów, a `pnpm check` daje rozpoznawalny wynik lintowania, kontroli typów i testów.

**Blocked by:** [01 — Ujednolicenie konfiguracji TypeScript](01-ujednolicenie-typescript.md), [03 — Rozszerzenie reguł Oxlint](03-reguly-oxlint.md)

**[Historyjki ze specyfikacji](../spec.md)** — 5, 6

## Kryteria akceptacji

- [x] Testy korzystają z `node:test` i istniejącej obsługi TypeScript. Odkrywanie obejmuje obecne 11 przypadków mapowania wejścia PR-a oraz nowe testy w uzgodnionym układzie.
- [x] `pnpm check` uruchamia lint, typecheck oraz testy. Każda porażka daje niezerowy kod wyjścia i wskazuje etap.
- [x] Pusty zestaw testów nie daje fałszywego sukcesu. Nie ma podwójnego uruchomienia tego samego zestawu.
- [x] Sprawdzenie działa bez produkcyjnych danych dostępu i bez połączenia z modelem.

## Dowód wykonania

Zapis udanego `pnpm check` z liczbą testów i przykładowego niepowodzenia z identyfikacją etapu oraz kodem wyjścia.

## Comments

[PR #9](https://github.com/anrunt/ReviewLab/pull/9) scalono z `sdlc-audit/deps-04`. W chwili zamykania zadania polecenia `pnpm check` i `pnpm test` nie były jeszcze dostępne na `feature/automatic-review`.

Według opisu PR-a `pnpm check` przeszedł bez poświadczeń i zaliczył 11 z 11 testów. Dodatkowy test uruchomił się raz. Celowa porażka wskazała etap `test` i kod wyjścia 1. Brak plików testowych również zakończył `pnpm test` kodem 1.
