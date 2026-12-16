# 04: Wspólne polecenie sprawdzania projektu

Status: ready-for-agent

**Etap 1** — Statyczne zabezpieczenia jakości

**What to build:** `pnpm test` uruchamia istniejący zestaw testów, a `pnpm check` daje rozpoznawalny wynik lintowania, kontroli typów i testów.

**Blocked by:** [01 — Ujednolicenie konfiguracji TypeScript](01-ujednolicenie-typescript.md), [03 — Rozszerzenie reguł Oxlint](03-reguly-oxlint.md)

**[Historyjki ze specyfikacji](../spec.md)** — 5, 6

## Kryteria akceptacji

- [ ] Testy korzystają z `node:test` i istniejącej obsługi TypeScript. Odkrywanie obejmuje obecne 11 przypadków mapowania wejścia PR-a oraz nowe testy w uzgodnionym układzie.
- [ ] `pnpm check` uruchamia lint, typecheck oraz testy. Każda porażka daje niezerowy kod wyjścia i wskazuje etap.
- [ ] Pusty zestaw testów nie daje fałszywego sukcesu. Nie ma podwójnego uruchomienia tego samego zestawu.
- [ ] Sprawdzenie działa bez produkcyjnych danych dostępu i bez połączenia z modelem.

## Dowód wykonania

Zapis udanego `pnpm check` z liczbą testów i przykładowego niepowodzenia z identyfikacją etapu oraz kodem wyjścia.
