# 24: Automatyczne wykrywanie funkcjonalności i odczyt issues

Status: ready-for-agent

**Etap 5** — CLI lokalnego trackera

**What to build:** `pnpm issues list` wykrywa funkcjonalności w lokalnym trackerze. `pnpm issues show <feature> <NN>` pokazuje pojedyncze zadanie, np. `pnpm issues show sdlc-audit 08`.

**Blocked by:** None (can start immediately)

**[Historyjki ze specyfikacji](../spec.md)** — 47, 48

## Kryteria akceptacji

- [ ] Wykrywanie korzysta z konwencji katalogu funkcjonalności ze specyfikacją i numerowanymi plikami issues. Dodanie innej funkcjonalności nie wymaga zmiany programu ani rejestru.
- [ ] Identyfikator składa się z funkcjonalności i lokalnego numeru. `list [feature]` i `show` udostępniają nazwę, numer, tytuł, status i zależności, a `show` również treść zadania i odnośnik do specyfikacji. Etap jest opcjonalny.
- [ ] Obie komendy obsługują `--json`, mają przewidywalną kolejność i sygnalizują brak lub niejednoznaczność wyboru. Nazwa spoza wykrytych funkcjonalności nie pozwala odczytać dowolnego pliku.
- [ ] CLI tylko czyta Markdown. Rozpoznaje odrębny układ `/wayfinder` i nie zalicza jego zadań do zwykłych issues.

## Dowód wykonania

Wyniki listowania rzeczywistych projektów oraz odczytu tego samego numeru z dwóch syntetycznych funkcjonalności. Porównanie zawartości trackera przed i po operacjach.
