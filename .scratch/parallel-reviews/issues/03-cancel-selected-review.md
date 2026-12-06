# 03: Anuluj wybrane review przez Ctrl+C

Status: ready-for-agent

**Blocked by:** [02 — Obsłuż dwa równoległe review na jednym Harnessie](02-parallel-reviews.md).

`Ctrl+C` w terminalu A anuluje pracę zleconą przez ten terminal. B może nadal pracować na wspólnym Harnessie i dostać własny raport.

## Kryteria akceptacji

- [ ] Podczas równoległych review `Ctrl+C` w terminalu A powoduje anulowanie A w procesie w tle. Aktywne żądanie modelu dla A otrzymuje sygnał przerwania, a B nadal wykonuje analizę i może zapisać swój raport.
- [ ] Jeśli proces przyjął zlecenie, `Ctrl+C` anuluje je także przed wyświetleniem ID. Zachowany stan A odzwierciedla etapy zapisane przed przerwaniem.
- [ ] Gdy B nadal pracuje, sprzątanie A zwalnia wyłącznie zasoby A potrzebne do wykonania zlecenia. Samo rozłączenie klienta bez anulowania nie zwalnia aktywnego zlecenia.
- [ ] Anulowanie ostatniego zlecenia uruchamia zamykanie Harnessu i zwolnienie blokady po zakończeniu sprzątania. Kolejne wywołanie CLI może rozpocząć pracę.

[Specyfikacja](../spec.md)
