# 05: Wznów wybrane review po awarii procesu w tle

Status: ready-for-agent

**Blocked by:** [04 — Obsłuż resume na wspólnym Harnessie](04-resume-on-shared-harness.md) oraz [comment-cleanup/03 — Zwalnianie blokady bazy rozmów po zakończeniu procesu](../../comment-cleanup/issues/03-harness-process-lock.md).

Po nagłym zakończeniu współdzielonego procesu użytkownik może użyć `resume <review-id>`. CLI uruchamia nowego właściciela bazy i odtwarza postęp wybranego review z istniejących danych. Weryfikacja obejmuje cały przebieg z procesem w tle, również dla danych pochodzących ze starszej wersji aplikacji.

## Kryteria akceptacji

- [ ] Po nagłym zakończeniu procesu `resume <review-id>` odzyskuje dostęp do bazy bez ręcznego usuwania blokady i kontynuuje wybraną ocenę od zapisanego stanu. Pozostałe niedokończone review nadal czekają na jawne wznowienie.
- [ ] Przy dwóch równoczesnych próbach po awarii tylko jeden nowy proces otwiera tę samą bazę. Oba CLI mogą połączyć się z nim zgodnie z zasadami wznowienia.
- [ ] Przejście ze starszej blokady pozwala wznowić zachowane review także w scenariuszu pozostawionego katalogu blokady. Stara i nowa wersja zachowują wyłączność na bazie podczas przejścia.
- [ ] Scenariusze awarii wykonuje się na odizolowanych danych na obsługiwanych systemach. Obejmują również odzyskiwanie lokalnego adresu procesu, jeśli system zostawia go na dysku.
- [ ] Jeśli proces w tle zniknie podczas oczekiwania na wynik, CLI kończy oczekiwanie czytelnym komunikatem i wskazuje możliwość wznowienia po ID, jeśli ID zostało już nadane. Nie składa po cichu nowego zlecenia review.

[Specyfikacja](../spec.md)
