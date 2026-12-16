# 07: Deterministyczne wykonanie pełnego review

Status: ready-for-agent

**Etap 2** — Scenariusze w node:test i skill $verify

**What to build:** Scenariusz `review:success` prowadzi od syntetycznego PR-a przez narzędzia modelu do raportu, który można odczytać po zamknięciu procesu analizy.

**Blocked by:** None (can start immediately)

**[Historyjki ze specyfikacji](../spec.md)** — 10, 11

## Kryteria akceptacji

- [ ] Punktem wejścia jest publiczny silnik review. Kontrolowane odpowiedzi HTTP zawierają dane PR-a, pliki, SHA i archiwum. `fauxProvider` i `fauxToolCall` z pi-ai odtwarzają znaną sekwencję odczytu i wysłania raportu.
- [ ] Rzeczywiste pi-durable, SQLite, system plików i walidacja raportu obsługują wykonanie. Odpowiedź narzędzia zawiera znaną treść ze snapshotu.
- [ ] Wynik zawiera oczekiwany raport. Snapshot znika, wejście i rozmowa pozostają, a ponowne otwarcie tego review zwraca ten sam raport bez kolejnego żądania modelu.
- [ ] Każdy przebieg używa własnego katalogu danych i syntetycznych poświadczeń. Próba nieprzewidzianego ruchu zewnętrznego kończy scenariusz błędem.
- [ ] Wykorzystano mechanizmy bibliotek oraz minimalną konfigurację na granicy silnika. Kod produkcyjny nie rozgałęzia się według trybu testowego.

## Dowód wykonania

Dwa przebiegi przez `node:test` od pustego katalogu danych. Zachować porównanie raportu z oczekiwanym wynikiem i liczniki żądań przed ponownym otwarciem oraz po nim.
