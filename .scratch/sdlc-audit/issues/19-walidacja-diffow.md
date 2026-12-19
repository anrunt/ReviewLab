# 19: Walidacja proponowanych diffów

Status: done

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Na rzeczywistych plikach i z użyciem Git agent sprawdza poprawność propozycji naprawy w raporcie. Każdy przypadek zachowuje oryginalną zawartość snapshotu. Warianty diffu można sprawdzić bezpośrednio przez `validateReviewPatch`. Pełny przebieg z Pi jest potrzebny tam, gdzie sprawdzamy wpływ błędu na rozmowę i limit korekt.

**Blocked by:** [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 37, 38

## Kryteria akceptacji

- [x] `patch:valid` akceptuje poprawny diff dla wskazanego pliku, a `patch:invalid` odrzuca uszkodzony diff oraz zmianę z niedopasowanym kontekstem.
- [x] `patch:line-limit` akceptuje 30 i odrzuca 31 dodanych i usuniętych linii łącznie. Linie kontekstu i nagłówki nie wchodzą do limitu.
- [x] `patch:multiple-files` odrzuca zmianę kilku plików. `patch:wrong-file` odrzuca poprawny diff wskazujący inny plik niż problem.
- [x] `patch:git-unavailable` odtwarza brak dostępu do Git w odizolowanym procesie. Powstaje błąd techniczny bez zużycia korekty raportu.

## Dowód wykonania

Wyniki sześciu przypadków wraz z rozróżnieniem obu granic limitu i porównaniem zawartości plików przed walidacją i po niej. Przepuszczenie 31 linii musi zostać wykryte.

## Comments

Scalono do `feature/automatic-review` w [PR #19](https://github.com/anrunt/ReviewLab/pull/19). Zweryfikowano ponownie po pełnej integracji Etapu 3 w [PR #23](https://github.com/anrunt/ReviewLab/pull/23) ([przebieg GitHub Actions](https://github.com/anrunt/ReviewLab/actions/runs/50495906174/job/155808512800)).

Prawdziwy Git przyjął 30 i odrzucił 31 zmienionych linii. Zawartość snapshotu została bez zmian. Brak Git dał błąd techniczny i 0 zużytych korekt. Kontrolne podniesienie limitu do 31 przerwało scenariusz zgodnie z oczekiwaniem.

Wybrana reprodukcja: `pnpm test patch:`.
