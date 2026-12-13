# 15: Wstrzymywanie i wznawianie oczekiwania na gotowość PR-a

Status: ready-for-agent

**What to build:** Autor może oznaczyć draft jako gotowy, wycofać gotowość podczas oczekiwania i ponownie wrócić do kolejki z tym samym zleceniem.

**Blocked by:** [13 — Automatyczne wykonywanie oczekujących review](13-automatyczne-wykonanie.md)

**Historyjki ze specyfikacji** — 20, 21, 23, 26, 29

## Kryteria akceptacji

- [ ] Draft otwarty po włączeniu repozytorium czeka bez komentarza, zajmowania miejsca i użycia modelu. Zdarzenie gotowości bez wcześniejszego zlecenia nie tworzy review.
- [ ] Pierwsze `ready_for_review` umieszcza PR na końcu kolejki, a bot tworzy komentarz. Kolejne przejście do gotowości po wstrzymaniu aktualizuje istniejący komentarz.
- [ ] Przed analizą `converted_to_draft` przenosi zlecenie do `waiting_for_ready`, zatrzymuje oczekiwanie na pierwszy komentarz i aktualizuje już istniejący komentarz informacją o wstrzymaniu.
- [ ] Serwer zestawia zdarzenia z bieżącym stanem PR-a. Spóźniona lub powtórzona dostawa nie przesuwa gotowego PR-a, nie tworzy duplikatu i nie cofa rozpoczętej lub zakończonej pracy.
- [ ] Powrót do draftu po rozpoczęciu analizy pozwala dokończyć review dla ustalonego SHA.
