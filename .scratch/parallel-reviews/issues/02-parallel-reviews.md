# 02: Obsłuż dwa równoległe review na jednym Harnessie

Status: ready-for-agent

**Blocked by:** [01 — Uruchom pojedyncze review w procesie w tle](01-review-in-background-process.md).

Osoba zlecająca review w drugim terminalu może rozpocząć analizę podczas pracy pierwszego. Jeden proces wykonuje oba review wspólnym Harnessem. Każde zlecenie korzysta z własnej rozmowy, kontekstu PR-a i snapshotu repozytorium.

## Kryteria akceptacji

- [ ] Dwa `review` uruchomione w osobnych terminalach robią postępy w tym samym czasie. Każde używa właściwych SHA, kontekstu PR-a, snapshotu i wersji odniesienia. Każdy terminal dostaje ID oraz wynik swojego review.
- [ ] Dwa niemal jednoczesne starty prowadzą do jednego właściciela bazy i do wykonania obu zleceń. CLI, którego proces nie uzyskał blokady, automatycznie łączy się z procesem, który ją uzyskał.
- [ ] Sukces albo błąd A zwalnia zasoby A, a aktywne B kontynuuje pracę. Harness i blokada pozostają aktywne do zakończenia i posprzątania ostatniego zlecenia.
- [ ] Zlecenie przyjęte przed rozpoczęciem zamykania utrzymuje proces przy życiu. Zlecenie zgłoszone podczas zamykania ponawia próbę po zwolnieniu blokady i wykonuje się raz.
- [ ] Narzędzia, walidacja, korekta i zapis raportu działają na stanie rozmowy, która je uruchomiła. Równoległe review nie uruchamiają zaległej analizy, której użytkownik jeszcze nie wskazał do wznowienia.

[Specyfikacja](../spec.md)
