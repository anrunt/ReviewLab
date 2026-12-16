# 10: Przerwanie i wznowienie procesu w scenariuszu

Status: ready-for-agent

**Etap 2** — Scenariusze w node:test i skill $verify

**What to build:** Scenariusz może zatrzymać proces Node w potwierdzonym punkcie przebiegu i wznowić to samo review w innym procesie. Pierwszą demonstracją jest przebieg rozwijany w tickecie 11.

**Blocked by:** [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 17

## Kryteria akceptacji

- [ ] Proces sterujący czeka na obserwowalne zdarzenie, np. potwierdzenie trwałego zapisu. Brak zdarzenia w wyznaczonym czasie kończy przebieg błędem. Stałe opóźnienie nie stanowi dowodu osiągnięcia punktu.
- [ ] Proces kończy się bez zwykłego zamknięcia silnika. Następny proces dostaje ten sam identyfikator review, katalog danych i bazę SQLite. Nie dziedziczy stanu w pamięci.
- [ ] Da się rozróżnić awarię, kontrolowane anulowanie i zwykłe zakończenie. Wcześniejsze wyjście procesu nie jest uznawane za udaną symulację awarii.
- [ ] Po powodzeniu i błędzie procesy potomne oraz katalogi scenariusza są sprzątane z zachowaniem dowodu przebiegu.

## Dowód wykonania

Chronologia demonstracji zawiera dwa różne PID-y, wspólny identyfikator review, potwierdzony punkt przerwania, sposób zakończenia i wynik odczytu w drugim procesie.
