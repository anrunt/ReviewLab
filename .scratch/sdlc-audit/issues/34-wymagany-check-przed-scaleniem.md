# 34: Blokada scalania PR-a bez pomyślnego `pnpm check`

Status: ready-for-agent

**Etap 1** — Statyczne zabezpieczenia jakości

**What to build:** W ustawieniach GitHuba dla `anrunt/ReviewLab` wymagaj wyniku zadania `check` z workflow `Project checks` przed scaleniem PR-a. Zadanie uruchamia `pnpm check`.

**Blocked by:** [05 — Automatyczna weryfikacja w CI i pre-commit](05-ci-i-pre-commit.md)

**[Historyjki ze specyfikacji](../spec.md)** — 8

## Kryteria akceptacji

- [ ] Aktywna reguła GitHuba obejmuje `master` oraz `feature/automatic-review`, dopóki ta druga gałąź służy do integracji zmian. Przed włączeniem reguły potwierdzono, że PR-y do obu gałęzi uruchamiają `check` z GitHub Actions.
- [ ] Brak wyniku dla aktualnej wersji PR-a, trwające sprawdzanie lub błąd `pnpm check` blokują scalenie również dla właściciela repozytorium. Pominięcie lokalnego hooka nie pozwala ominąć reguły.
- [ ] Po poprawce GitHub ponownie uruchamia sprawdzanie. Sukces usuwa blokadę wynikającą z tej reguły. Zmiana nie wymaga dodatkowego zatwierdzenia przez recenzenta.

## Dowód wykonania

Zapisz zakres aktywnej reguły, nazwę wymaganego zadania i jego źródło. Na tym samym próbnym PR-ze pokaż blokadę po błędzie i jej ustąpienie po poprawce. Dołącz odnośniki do obu przebiegów CI i potwierdzenie stanu scalania na GitHubie. Zamknij próbny PR bez scalania.
