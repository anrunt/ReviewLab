# 01: Ujednolicenie konfiguracji TypeScript

Status: done

**Etap 1** — Statyczne zabezpieczenia jakości

**What to build:** Programista uruchamia `pnpm typecheck` z katalogu głównego. Wynik obejmuje cały utrzymywany przez zespół kod TypeScript, także poza katalogami źródłowymi.

**Blocked by:** None (can start immediately)

**[Historyjki ze specyfikacji](../spec.md)** — 1, 2

## Kryteria akceptacji

- [x] TypeScript sprawdza aplikacje, pakiety, ich testy i własne narzędzia, w tym projektową wtyczkę Oxlint. Zakres kontroli nie wymaga zmian w źródłach zewnętrznej wtyczki anti-slop.
- [x] `skipLibCheck` jest włączone we wspólnej konfiguracji. `strict` i sprawdzanie użycia API zależności w kodzie projektu pozostają aktywne.
- [x] Wszystkie ujawnione błędy we własnym kodzie są rozwiązane bez supresji, modyfikacji zainstalowanych paczek i generowania plików wynikowych.

## Dowód wykonania

Wynik `pnpm typecheck` i wyciąg z listy plików kompilatora z przedstawicielem każdej istniejącej grupy. W odizolowanej kopii błędny argument wywołania w teście lub narzędziu ma przerwać sprawdzenie.

## Comments

[PR #7](https://github.com/anrunt/ReviewLab/pull/7) scalono z `feature/automatic-review`. Według opisu PR-a `pnpm typecheck` i `pnpm lint` przeszły. Na liście z `tsc --listFilesOnly` znalazły się m.in. `apps/cli/src/cli.ts`, `packages/reviewer/src/run-review.ts`, `packages/reviewer/test/review-input.test.ts` i `tools/oxlint/project.ts`. Błędny argument w tymczasowym narzędziu wywołał TS2769 i kod wyjścia 1.
