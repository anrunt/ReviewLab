# 35: Scenariuszowa weryfikacja webhooka i pierwszego komentarza

Status: done

**Etap 7** — Przyszłe rozszerzenia

**What to build:** Podpisane zdarzenie otwarcia PR-a trafia do aplikacji Review Lab. Scenariusze sprawdzają odpowiedź HTTP, trwały stan zlecenia i komentarze na lokalnym serwerze GitHuba. Obejmują zakres [automatic-review/11](../../automatic-review/issues/11-webhook-i-komentarz.md). Pełny przebieg z kolejką i raportem pozostaje w [zadaniu 32](32-serwer-http.md).

**Blocked by:** [20 — Integracja scenariuszy z CI](20-verify-w-ci.md)

**[Historyjki ze specyfikacji](../spec.md)** — 63, 64

## Kryteria akceptacji

- [x] Podczas wstrzymanego odczytu PR-a webhook zwraca 204, a drugie połączenie SQLite widzi zapisane zlecenie. W trakcie publikacji widać rozpoczętą próbę bez potwierdzonego ID.
- [x] Dla gotowego PR-a powstaje jeden komentarz pod właściwym PR-em. Znacznik zawiera ID zlecenia, a po potwierdzeniu SQLite przechowuje ID komentarza nadane przez serwer HTTP.
- [x] Ponowna dostawa, inna dostawa dla tego samego PR-a i powtórzenie po restarcie nie dublują zlecenia ani komentarza.
- [x] Błędne lub nieobsługiwane zdarzenia nie zlecają pracy. Draft, zamknięcie, scalenie i utrata dostępu w trakcie weryfikacji dają właściwe stany bez publikacji.
- [x] Scenariusze rozróżniają błędy przejściowe i trwałe przy odczycie PR-a oraz zapisie komentarza. Utrata odpowiedzi po zapisie pozostawia jeden komentarz bez lokalnego potwierdzenia.

## Dowód wykonania

Porównanie tego samego scenariusza z wersją sprzed publikacji komentarza i z wersją bieżącą. Wynik pokazuje liczbę komentarzy i zleceń oraz zgodność identyfikatorów. Bez połączeń z prawdziwym GitHubem i bez ujawniania danych sesji.

## Comments

Ten sam scenariusz `pnpm test github-review:opened` uruchomiono na dwóch wersjach serwera z tymi samymi plikami testowymi.

- Na `a68ba7d` webhook zwrócił 204 i SQLite zawierał jedno zlecenie. Test wykrył brak komentarza pod `octo/one#17` (`0 !== 1`).
- Na `60743ac` powstało jedno zlecenie i jeden komentarz. Stan końcowy to `queued` i `published`. Znacznik zawierał ID zlecenia, a `comment_id` odpowiadało identyfikatorowi nadanemu przez lokalne API.

Przy wstrzymanym odczycie PR-a drugi klient SQLite odczytał `pending_verification` po odpowiedzi 204. Podczas oczekiwania na odpowiedź na POST widział `sending` i puste `comment_id`. Po zerwaniu połączenia po zapisie, restarcie i ponownej dostawie pozostał jeden komentarz i stan `unconfirmed`.

Przeszły `pnpm test github-review:` (17), `pnpm test github-installation:` (5) oraz `pnpm test github-app:` (4). Po przeglądzie przeprowadzonym przez Gemini Neon High `pnpm check` potwierdził poprawność lintowania i typów oraz 96/96 testów bez pominięć.

Scenariusze uruchamiają `createApp` w osobnym procesie Node z tymczasową bazą. Używają lokalnego serwera HTTP w roli GitHuba i testowych danych rejestracji GitHub App. Nie wysyłają komentarzy do GitHuba ani zapytań do modelu. Odzyskiwanie publikacji i wykonanie analizy pozostają poza zakresem.
