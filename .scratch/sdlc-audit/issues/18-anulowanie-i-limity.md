# 18: Anulowanie i limity czasu review

Status: ready-for-agent

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Scenariusze sprawdzają obserwowalne przerwanie działania, stan review po zamknięciu i możliwość dalszego użycia zasobów.

**Blocked by:** [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 35, 36

## Kryteria akceptacji

- [ ] `review:cancel-analysis` anuluje aktywne żądanie. Dostawca obserwuje przerwanie, wynik ma status `interrupted`, a rozmowę można później wznowić.
- [ ] `review:cancel-snapshot` wysyła sygnał podczas pobierania. Analiza nie startuje, wynik wskazuje przerwanie i możliwe jest ponowne przygotowanie snapshotu.
- [ ] `review:timeout` doprowadza do przekroczenia limitu analizy w kontrolowanym czasie. Wynik rozróżnia timeout od jawnego anulowania, bez oczekiwania na pełny produkcyjny limit.
- [ ] Po zakończeniu nie pozostają aktywne żądania ani blokady uniemożliwiające ponowne otwarcie review.

## Dowód wykonania

Zapisać moment sygnału, reakcję dostawcy lub HTTP i wynik ponownego otwarcia. Sam powrót z oczekiwania przy nadal aktywnym żądaniu musi zakończyć scenariusz błędem.
