# 18: Anulowanie i limity czasu review

Status: done

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Scenariusze sprawdzają obserwowalne przerwanie działania, stan review po zamknięciu i możliwość dalszego użycia zasobów.

**Blocked by:** [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 35, 36

## Kryteria akceptacji

- [x] `review:cancel-analysis` anuluje aktywne żądanie. Dostawca obserwuje przerwanie, wynik ma status `interrupted`, a rozmowę można później wznowić.
- [x] `review:cancel-snapshot` wysyła sygnał podczas pobierania. Analiza nie startuje, wynik wskazuje przerwanie i możliwe jest ponowne przygotowanie snapshotu.
- [x] `review:timeout` doprowadza do przekroczenia limitu analizy w kontrolowanym czasie. Wynik rozróżnia timeout od jawnego anulowania, bez oczekiwania na pełny produkcyjny limit.
- [x] Po zakończeniu nie pozostają aktywne żądania ani blokady uniemożliwiające ponowne otwarcie review.

## Dowód wykonania

Zapisać moment sygnału, reakcję dostawcy lub HTTP i wynik ponownego otwarcia. Sam powrót z oczekiwania przy nadal aktywnym żądaniu musi zakończyć scenariusz błędem.

## Comments

Scalono do `feature/automatic-review` w [PR #22](https://github.com/anrunt/ReviewLab/pull/22). Zweryfikowano ponownie po pełnej integracji Etapu 3 w [PR #23](https://github.com/anrunt/ReviewLab/pull/23) ([przebieg GitHub Actions](https://github.com/anrunt/ReviewLab/actions/runs/50495906174/job/155808512800)).

Przerwanie dotarło do HTTP i do aktywnego żądania modelu. Jawny sygnał dał status interrupted, a upływ limitu odrębny błąd. Ponowne otwarcie sprawdziło zwolnienie zasobów.

Wybrana reprodukcja: `pnpm test review:cancel-analysis`.
