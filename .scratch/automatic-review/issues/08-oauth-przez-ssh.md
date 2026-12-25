# 08: Logowanie OpenAI na zdalnym VPS-ie

Status: done

**What to build:** Zalogowany administrator łączy instancję Review Lab działającą w Dockerze na zdalnym VPS-ie z kontem OpenAI bezpośrednio z panelu HTTPS — przez wklejenie pełnego adresu powrotnego (`manual_code`) albo opcjonalnie przez jednorazowy tunel `ssh -L` bez osobnej paczki `npx`.

**Blocked by:** [05 — Uruchomienie serwera przez Docker Compose](05-docker-compose.md), [07 — Połączenie konta OpenAI z panelu](07-openai-oauth.md)

**Historyjki ze specyfikacji** — 8, 9, 10

## Kryteria akceptacji

- [x] Podczas aktywnej próby logowania OpenAI serwer odblokowuje ścieżkę `manual_code` przez chroniony endpoint JSON (`POST`, sesja administratora, zgodny `Origin`, własność próby) i przed przekazaniem adresu do `pi-ai` weryfikuje adres `http://127.0.0.1:1455/auth/callback`, zgodność `state` oraz wymagane parametry (lub obsługuje odmowę z poprawnym `state`).
- [x] Błędny, niepełny lub obcy adres powrotny zwraca neutralny komunikat błędu bez ujawniania adresu, parametrów ani błędów dostawcy (zgodnie z ADR-0002) i nie przerywa trwającej próby logowania.
- [x] Panel w trakcie oczekiwania na logowanie uprzedza o oczekiwanym błędzie połączenia z `127.0.0.1:1455` na zdalnym serwerze, udostępnia zamaskowane pole do wklejenia pełnego adresu powrotnego i potwierdza połączenie po wymianie tokenów (lokalny automatyczny callback z `#07` nadal działa bez zmian).
- [x] Panel oraz dokumentacja wdrożenia (`docs/deployment.md`) udostępniają opcjonalną jednorazową komendę `ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:1455:127.0.0.1:1455 <user>@<vps-host>` dla automatycznego przekierowania. Port powrotny na hoście Dockera pozostaje wyłącznie lokalny (`127.0.0.1:1455`), a po zakończeniu logowania serwer utrzymuje połączenie bez komputera administratora.
- [x] Anulowanie, wylogowanie, błąd wymiany lub przekroczenie czasu poprawnie przerywają próbę i zamykają lokalny serwer powrotny bez fałszywego potwierdzenia połączenia.

## Comments

`pnpm check` (lint, typecheck, 68/68 testów w tym 10/10 `openai:`), `pnpm build:web` i `pnpm tracker validate` przeszły. Dodano dwa czarnoskrzynkowe testy dla `POST /api/openai/login/complete`: `openai:manual-complete` (odrzucenie złych URL-i / `state` / braków bez przerwania próby i bez wycieków, poprawne dokończenie i zwolnienie portu `1455`) oraz `openai:manual-access-and-denial` (`401`/`403`/`415`, własność sesji, odmowa `?error=...` bez wycieku).

Zweryfikowano na żywo w przeglądarce T3 Code z prawdziwym kontem ChatGPT i `PI_OAUTH_CALLBACK_HOST=127.0.0.2` (symulacja zdalnego VPS-a z `ERR_CONNECTION_REFUSED` na `127.0.0.1:1455`): błędny adres zwrócił `400` bez przerwania próby i wyczyścił zamaskowane pole, a wklejenie skopiowanego adresu powrotnego zwróciło `204`, przełączyło panel w stan `Connected`, zapisało `auth.json` (`0600`) i zwolniło port `1455`. Opcjonalny tunel `ssh -L` na fizycznym VPS-ie pozostaje do sprawdzenia przy wdrożeniu.
