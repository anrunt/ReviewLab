# 03: Jednorazowy kod konfiguracyjny i potwierdzenie dostępu do serwera

Status: done

**Etap 2** — Udostępnienie panelu i potwierdzenie dostępu

**What to build:** Właściciel odczytuje kod na serwerze i wpisuje go ręcznie w panelu. Tylko przeglądarka, która skutecznie potwierdziła kod, uzyskuje na krótko prawo do ustawienia hasła. Potwierdzenie można sprawdzić w statusie przeglądarki przed wdrożeniem formularza hasła.

**Blocked by:** [01 — Pierwsze uruchomienie serwera i panelu administratora](01-pierwsze-uruchomienie.md)

**Historyjki ze [specyfikacji](../spec.md)** — 6–8, 10, 12–15, 18, 22, 27

## Kryteria akceptacji

- [x] Po otwarciu bazy nieskonfigurowanej instancji serwer generuje losowy kod przez `node:crypto`. Kod jest ważny 15 minut. Do weryfikacji serwer przechowuje w pamięci skrót SHA-256 i termin ważności.
- [x] Interaktywny terminal pokazuje kod i termin ważności. Prywatny plik z uprawnieniami `0600` pozwala odzyskać ten sam kod. Przy pracy w tle logi wskazują miejsce odczytu bez ujawniania kodu. Po wykorzystaniu lub wygaśnięciu kodu plik znika.
- [x] Formularz na `/setup` wysyła pole `code` do `POST /api/setup/verify`. Serwer wymaga JSON, sprawdza pochodzenie żądania względem adresu aplikacji, ogranicza częstotliwość prób i porównuje skróty w stałym czasie.
- [x] Prawidłowy kod wydaje na 10 minut cookie `setup_session` z `HttpOnly`, `SameSite=Lax`, ograniczeniem do hosta i `Secure` przy HTTPS. Status potwierdza `setupInProgress` tylko w tej przeglądarce. Sesja nie daje dostępu administratora.
- [x] Błędny, wykorzystany lub wygasły kod nie nadaje uprawnień, również przy bezpośrednim wywołaniu API. Z dwóch równoczesnych prób użycia tego samego kodu dokładnie jedna może się udać.
- [x] Po wygaśnięciu uprawnienia właściciel otrzymuje instrukcję odnowienia dostępu. Restart przed ukończeniem konfiguracji unieważnia stary kod i sesję konfiguracji oraz wydaje nowy kod. Błąd bazy uniemożliwia jego wydanie.

## Comments

### 2026-12-21 — odbiór lokalny

- Na izolowanych bazach sprawdzono `pnpm start` i `pnpm dev:app` w terminalu i z przekierowanym wyjściem. Terminal pokazał adres formularza, kod i termin ważności. Plik `setup-code` miał tryb `0600`. Przy przekierowaniu wyjścia log zawierał ścieżkę do pliku i nie zawierał kodu.
- W Chromium sprawdzono /setup przez Vite i z buildu Hono, także za lokalnym proxy HTTPS. Formularz przyjął kod wpisany małymi literami bez myślników. Po potwierdzeniu plik zniknął. W dwóch osobnych sesjach przeglądarki tylko jedna dostała `setupInProgress: true`, w obu `authenticated` i `configured` pozostały fałszywe.
- Bezpośredni POST /api/setup/verify odrzucił brakujący lub obcy Origin (403) i inny typ treści (415). Po trzech błędnych kodach kolejna próba zwróciła 429 z Retry-After. Po upływie minuty dwa równoczesne żądania z tym samym poprawnym kodem dały 204 i 410. Ponowne użycie dało 410. Sprawdzono Max-Age=600, HttpOnly, SameSite=Lax, brak Domain oraz Secure przy HTTPS nawet ze zmienionym X-Forwarded-Proto.
- Po restarcie poprzedni kod i cookie nie nadawały uprawnień, a nowy kod działał. Uszkodzona baza zatrzymała start przed wydaniem kodu. Przy istniejącym administratorze serwer usunął pozostawiony plik i odrzucił weryfikację.
- Wygaśnięcie sprawdzono ręcznie w osobnej kopii z czasami skróconymi do 15 i 10 sekund. Plik zniknął, wygasły kod zwrócił 410 i ponownie przesłane cookie po terminie dało `setupInProgress: false`. W projekcie czasy wynoszą odpowiednio 15 i 10 minut.
- Po integracji przeszły `pnpm build:web` i `pnpm check` (lint, typy i 47 istniejących testów). Powtórzono ręczne potwierdzenie po instalacji z zamrożonym lockfile. Zmiany lokalne, bez commita i PR-a.
