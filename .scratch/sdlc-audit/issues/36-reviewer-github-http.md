# 36: Komunikacja silnika review z lokalnym API GitHuba przez HTTP

Status: done

**Etap 7** — Przyszłe rozszerzenia

**What to build:** Scenariusze silnika używają rzeczywistego klienta Octokit i jednego współdzielonego serwera testowego uruchamianego lokalnie. Obejmują przygotowanie wejścia, pobieranie snapshotu i obsługę błędów. Produkcyjnie klient nadal korzysta z domyślnego adresu GitHuba.

**Blocked by:** [35 — Scenariuszowa weryfikacja webhooka i pierwszego komentarza](35-webhook-comment.md)

**[Historyjki ze specyfikacji](../spec.md)** — 28, 29, 68

## Kryteria akceptacji

- [x] Siedem plików scenariuszy korzysta ze wspólnego serwera HTTP. Testy nie zwracają spreparowanych odpowiedzi przez globalny fetch i blokują przypadkowe połączenia zewnętrzne.
- [x] Pobranie listy 101 i 200 plików obejmuje drugą stronę. 201 plików i zmiana SHA w trakcie odczytu przerywają przygotowanie danych.
- [x] Klient obsługuje przekierowanie po archiwum. Zerwanie połączenia i uszkodzone archiwum zatrzymują przygotowanie snapshotu przed analizą.
- [x] Odmowa dostępu i wyczerpanie limitu zapytań dają odpowiednie błędy.
- [x] Dotychczasowe scenariusze obejmujące wznowienia, blokady, anulowanie, raporty i odczyty plików nadal przechodzą.

## Dowód wykonania

Wyniki scenariuszy, liczba pobranych stron i plików, wynik obsługi przekierowania i awarii oraz wynik kontroli całego projektu.

## Comments

Na bazie `111a3aa` polecenie `pnpm check` potwierdziło 96/96 testów. W siedmiu plikach testów silnika było 10 podmian globalnego `fetch`. Po zmianie jest ich 0. Serwer testowy odbiera żądania Octokita, a Undici ogranicza połączenia HTTP w tych scenariuszach do `127.0.0.1`. W tymczasowej kopii zmiana adresu na niedozwolony zakończyła się błędem `External HTTP request blocked`.

- `pnpm test input:` — 6/6. W osobnej kopii przerwanie paginacji po pierwszej stronie wywołało błąd `expected 101 files, received 100`. Poprawna wersja pobrała 101 oraz 200 plików na dwóch stronach i dopasowała ostatni diff. Przy 201 plikach odrzuciła PR przed pobraniem listy. Zmiana SHA zatrzymała review. HTTP 403 dało odpowiednio `GITHUB_FAILED` i `GITHUB_RATE_LIMIT`.
- `pnpm test snapshot:` — 10/10. Po HTTP 302 drugi serwer otrzymał jedno żądanie bez nagłówka autoryzacji. Zawartość obu plików się zgadzała. Uszkodzone archiwum i przerwanie transferu dały `SNAPSHOT_FAILED` i zero wywołań modelu.
- `pnpm test review:` — 23/23. `pnpm test patch:` — 6/6. Po czystej instalacji `pnpm install --frozen-lockfile --offline` przeszły również `review:cancel-snapshot` i `review:resume-preserves-input`. Serwer zaobserwował zamknięcie połączenia przy anulowaniu. Wznowienie z gotowym snapshotem nie ponowiło pobierania.
- Po przeglądzie Gemini Neon High `pnpm check` potwierdził lint, typy i 104/104 testy bez pominięć.

Domyślny adres API nadal wybiera Octokit. Scenariusze używają lokalnego HTTP i przygotowanych odpowiedzi modelu. Połączenia z produkcyjnym GitHubem i ocena jakości modelu pozostają poza zakresem.
