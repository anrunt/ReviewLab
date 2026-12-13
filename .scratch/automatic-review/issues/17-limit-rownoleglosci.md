# 17: Ustawianie limitu równoległych review

Status: ready-for-agent

**What to build:** Administrator ustawia w panelu liczbę analiz, które mogą działać w tym samym czasie w całej instancji. Zmiana działa podczas pracy serwera.

**Blocked by:** [13 — Automatyczne wykonywanie oczekujących review](13-automatyczne-wykonanie.md)

**Historyjki ze specyfikacji** — 30, 31, 32

## Kryteria akceptacji

- [ ] Domyślnie zaznaczone ograniczenie pozwala na jedno review. Po włączeniu limitu panel akceptuje tylko dodatnią liczbę całkowitą. Wyłączenie ograniczenia oznacza `Unlimited`.
- [ ] Ustawienie przetrwa restart. Przy pełnym limicie gotowe PR-y czekają według czasu wejścia do kolejki, a przydział miejsc nie przekracza limitu nawet po równoczesnych webhookach.
- [ ] Zwiększenie limitu lub wybranie `Unlimited` natychmiast pozwala uruchomić kolejne gotowe review. Wyłączenie limitu aplikacji nie omija ograniczeń dostawcy modelu.
- [ ] Obniżenie limitu pozwala dokończyć aktywne analizy. Nowa rusza dopiero wtedy, gdy liczba aktywnych spadnie poniżej nowej wartości.
- [ ] Drafty oraz oczekiwanie na pierwszy komentarz i publikację raportu nie zajmują miejsc. Po zwolnieniu miejsca najstarsze uprawnione zlecenie rusza bez nowego webhooka.
