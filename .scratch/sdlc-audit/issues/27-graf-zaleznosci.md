# 27: Prezentacja grafu zależności

Status: ready-for-agent

**Etap 5** — CLI lokalnego trackera

**What to build:** `pnpm tracker graph <feature>` prezentuje zależności wybranego projektu w terminalu i jako dane `--json` do dalszego planowania.

**Blocked by:** [25 — Obliczanie dostępnych i zablokowanych zadań](25-gotowosc-zadan.md)

**[Historyjki ze specyfikacji](../spec.md)** — 53

## Kryteria akceptacji

- [ ] Każdy węzeł zawiera numer, tytuł i status. Kierunek relacji między zadaniem a warunkiem jego rozpoczęcia jest opisany i jednoznaczny.
- [ ] Widać zadania niezależne, wspólne zależności i kolejne możliwe grupy po ukończeniu poprzedników. Widok odróżnia przyszłe możliwości od bieżącego `ready`.
- [ ] Wynik nie sugeruje braku konfliktów w kodzie na podstawie samego braku zależności. Błędne dane nie dają pozornie poprawnego planu.
- [ ] Graf korzysta z tego samego odczytu i reguł gotowości co pozostałe komendy, bez zapisywania dodatkowej reprezentacji trackera.

## Dowód wykonania

Czytelny wynik tekstowy i JSON dla dwóch niezależnych zadań odblokowujących trzecie oraz dla niezależnego zadania oczekującego na człowieka.
