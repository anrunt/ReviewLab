# 34: Blokada scalania PR-a bez pomyślnego `pnpm check`

Status: done

**Etap 1** — Statyczne zabezpieczenia jakości

**What to build:** W ustawieniach GitHuba dla `anrunt/ReviewLab` na gałęzi `feature/automatic-review` wymagaj wyniku zadania `check` z workflow `Project checks` przed scaleniem PR-a. Zadanie uruchamia `pnpm check`.

**Blocked by:** [05 — Automatyczna weryfikacja w CI i pre-commit](05-ci-i-pre-commit.md)

**[Historyjki ze specyfikacji](../spec.md)** — 8

## Kryteria akceptacji

- [x] Aktywna reguła GitHuba obejmuje `feature/automatic-review`. Przed włączeniem potwierdzono, że PR do tej gałęzi uruchamia `check` z GitHub Actions. Wdrożenie reguły na `master` zostało odłożone do integracji całego Automatic Review.
- [x] Brak wyniku dla aktualnej wersji PR-a, trwające sprawdzanie lub błąd `pnpm check` blokują scalenie osobom bez wyjątku. Tylko administratorzy repozytorium mogą ominąć regułę przy bezpośrednim pushu lub scalaniu PR-a.
- [x] Po poprawce GitHub ponownie uruchamia sprawdzanie. Sukces usuwa blokadę wynikającą z tej reguły. Zmiana nie wymaga dodatkowego zatwierdzenia przez recenzenta.

## Dowód wykonania

Zapisz zakres aktywnej reguły, nazwę wymaganego zadania i jego źródło. Na tym samym próbnym PR-ze pokaż blokadę po błędzie i jej ustąpienie po poprawce. Dołącz odnośniki do obu przebiegów CI i potwierdzenie stanu scalania na GitHubie. Zamknij próbny PR bez scalania.

## Comments

Zamknięte po weryfikacji na [próbnym PR #11](https://github.com/anrunt/ReviewLab/pull/11). [Aktywna reguła](https://github.com/anrunt/ReviewLab/rules/29739933) dotyczy tylko `feature/automatic-review` i wymaga `check` z GitHub Actions (`Project checks`, aplikacja `github-actions`, ID 15368). W czasie tej próby lista wyjątków była pusta, także dla właściciela. Nie wymagamy dodatkowej recenzji.

- `IN_PROGRESS` i [`FAILURE` po celowym błędzie typu](https://github.com/anrunt/ReviewLab/actions/runs/49912279129/job/153828429612): GitHub raportował `BLOCKED`.
- [`SUCCESS` po poprawce](https://github.com/anrunt/ReviewLab/actions/runs/49912432411/job/153828981168): GitHub raportował `CLEAN` / `MERGEABLE`.

Próbny PR zamknięto bez scalania. `master` pozostaje bez zmian zgodnie z decyzją właściciela; ochrona tej gałęzi jest poza zakresem zamknięcia tego zadania.

Po odrzuceniu bezpośredniego pushu właściciel zdecydował, że administratorzy mogą wysyłać drobne zmiany bez PR-a. Odczyt reguły po zmianie potwierdził jeden wyjątek dla roli administratora (`RepositoryRole`, ID 5, tryb `always`). Obejmuje on również scalanie PR-ów. Zakres gałęzi i wymagane zadanie pozostały bez zmian. [Workflow](../../../.github/workflows/check.yml) uruchamia się dla `push` bez filtrów oraz dla `pull_request`.

W kolejnej zmianie ograniczono `push` do `master` i `feature/automatic-review`, żeby aktualizacja zwykłej gałęzi roboczej z otwartym PR-em uruchamiała tylko `pull_request`. Nowy przebieg dla tego samego PR-a anuluje poprzedni, jeśli jeszcze trwa. Reguła ochrony i wyjątek dla administratorów pozostały bez zmian.
