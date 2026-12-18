# 05: Automatyczna weryfikacja w CI i pre-commit

Status: done

**Etap 1** — Statyczne zabezpieczenia jakości

**What to build:** Ta sama komenda sprawdza zmiany lokalnie przed commitem i w GitHub Actions przy zmianie PR-a.

**Blocked by:** [04 — Wspólne polecenie sprawdzania projektu](04-wspolne-sprawdzenie.md)

**[Historyjki ze specyfikacji](../spec.md)** — 7, 8

## Kryteria akceptacji

- [x] CI pobiera wersje Node i pnpm zadeklarowane przez projekt, instaluje zależności zgodnie z zamrożonym plikiem blokady i uruchamia `pnpm check`.
- [x] Projekt dostarcza odtwarzalny sposób aktywacji wersjonowanego hooka pre-commit na świeżym checkoutcie. Nie nadpisuje po cichu lokalnych hooków użytkownika.
- [x] Lokalny hook i CI przekazują niezerowy wynik sprawdzenia. Pominięcie hooka nie pomija CI.
- [x] Kolejne kontrole dodane do wspólnej komendy obowiązują w obu miejscach bez powielania listy kroków.

## Dowód wykonania

Zapis instalacji i uruchomienia hooka w czystej kopii oraz wynik GitHub Actions dla PR-a. Bez dostępu do uruchomionego CI oznaczyć ten dowód jako oczekujący.

## Comments

[PR #10](https://github.com/anrunt/ai-code-reviewer/pull/10) scalono z `feature/automatic-review` w `bc8df5b`. [Zadanie check w GitHub Actions](https://github.com/anrunt/ReviewLab/actions/runs/49887124828/job/153737962018) zakończyło się sukcesem. [Workflow](../../../.github/workflows/check.yml) reaguje na `pull_request` niezależnie od lokalnego hooka. Pobiera wersję Node z `.nvmrc` i pnpm z `packageManager`, wykonuje `pnpm install --frozen-lockfile` i tak jak [hook](../../../.githooks/pre-commit) uruchamia `pnpm check`. Listę kontroli definiuje wyłącznie [package.json](../../../package.json).

W czystym klonie `19e0dd1` z Node 25.8.0 i pnpm 12.10.1 sprawdzono instalację i działanie hooka.

- Po `pnpm install --frozen-lockfile` pierwsze `sh tools/install-git-hooks.sh` włączyło hook, a drugie potwierdziło, że jest już aktywny. `git hook run pre-commit` zaliczyło lint, kontrolę typów i 13/13 testów (kod 0).
- Po przeniesieniu `tsconfig.json` do katalogu nadrzędnego kontrola typów zgłosiła `TS18003`. Hook przekazał kod 2. W CI [celowy błąd typu na PR #11](https://github.com/anrunt/ReviewLab/actions/runs/49912279129/job/153828429612) zakończył zadanie niepowodzeniem, a [po poprawce sprawdzenie przeszło](https://github.com/anrunt/ReviewLab/actions/runs/49912432411/job/153828981168).
- W osobnych próbach z własnym `core.hooksPath` i istniejącym `.git/hooks/pre-commit` instalator zwrócił kod 1 i pozostawił ustawienie oraz plik bez zmian.
