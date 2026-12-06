# 04: Obsłuż resume na wspólnym Harnessie

Status: ready-for-agent

**Blocked by:** [02 — Obsłuż dwa równoległe review na jednym Harnessie](02-parallel-reviews.md).

`resume <review-id>` korzysta z tego samego procesu w tle co `review`. Użytkownik może kontynuować zapisaną ocenę obok innej aktywnej analizy albo jako pierwsze zlecenie po zwykłym zamknięciu procesu.

## Kryteria akceptacji

- [ ] `resume <review-id>` łączy się z działającym procesem albo uruchamia go na żądanie. Otwiera zapisaną rozmowę o tym ID i korzysta z jej SHA, kontekstu PR-a, konfiguracji i snapshotu.
- [ ] Wznowienie kontynuuje zapisany etap review lub zwraca wcześniej zapisany raport, jeśli wynik jest gotowy. Równoległe nowe review może nadal pracować i otrzymać wynik w swoim terminalu.
- [ ] Gdy dwa polecenia próbują wznowić to samo ID, najwyżej jedno wykonuje analizę. Drugie dostaje czytelny komunikat, że to review już trwa.
- [ ] Spośród kilku zapisanych, niedokończonych review analizę podejmuje tylko to wskazane do wznowienia. Pozostałe pozostają dostępne do późniejszego, indywidualnego wznowienia.

[Specyfikacja](../spec.md)
