# 13: Automatyczne wykonywanie oczekujących review

Status: ready-for-agent

**What to build:** Serwer sam wybiera najstarszy gotowy PR z potwierdzonym komentarzem, wykonuje review i zachowuje raport do publikacji. Przy dwóch gotowych PR-ach drugi rusza po zwolnieniu miejsca przez pierwszy, nawet gdy raport wciąż czeka na GitHuba.

**Blocked by:** [07 — Połączenie konta OpenAI z panelu](07-openai-oauth.md), [11 — Przyjęcie webhooka i pierwszy komentarz bota](11-webhook-i-komentarz.md)

**Historyjki ze specyfikacji** — 22, 26, 27, 28, 30, 32, 43

## Kryteria akceptacji

- [ ] Po zapisie zlecenia, potwierdzeniu komentarza, starcie serwera i zwolnieniu miejsca ten sam proces sprawdza kolejkę bez cyklicznego odpytywania SQLite. Domyślnie działa jedno review naraz.
- [ ] Przydział miejsca jest odporny na równoczesne sygnały i nie gubi nowej pracy. Krótka transakcja rezerwuje zlecenie tylko raz. Wywołania GitHuba i modelu odbywają się poza transakcją.
- [ ] Zlecenie bez potwierdzonego komentarza nie zajmuje miejsca i nie blokuje następnego gotowego PR-a. Tuż przed pracą serwer ponownie sprawdza dostęp, otwarcie i gotowość PR-a.
- [ ] Serwer używa dostępu właściwej instalacji GitHub App, wybiera aktualny commit i zapisuje spójne wejście wraz z SHA, wersją odniesienia, zmianami i promptem. Późniejsze commity nie zmieniają oceny ani nie tworzą kolejnego review.
- [ ] Serwer wiąże zlecenie z identyfikatorem review przed analizą, przechodzi do `running` i wywołuje wspólny silnik bez procesu CLI. Błąd przygotowania snapshotu zatrzymuje pracę przed wywołaniem modelu.
- [ ] Zwalidowany raport trafia do trwałego magazynu, zlecenie przechodzi do `publishing`, a miejsce zwalnia się również przy błędzie analizy. Błąd końcowy jest odróżnialny od przerwanej pracy.
- [ ] Dla dwóch kolejnych PR-ów można odczytać dwa zapisane wyniki powiązane z właściwymi SHA bez oczekiwania na aktualizację komentarzy przez zadanie 14.
