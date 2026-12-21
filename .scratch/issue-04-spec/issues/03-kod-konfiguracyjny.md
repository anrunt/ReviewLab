# 03: Jednorazowy kod konfiguracyjny i potwierdzenie dostępu do serwera

Status: ready-for-agent

**Etap 2** — Udostępnienie panelu i potwierdzenie dostępu

**What to build:** Właściciel odczytuje kod na serwerze i wpisuje go ręcznie w panelu. Tylko przeglądarka, która skutecznie potwierdziła kod, uzyskuje na krótko prawo do ustawienia hasła. Potwierdzenie można sprawdzić w statusie przeglądarki przed wdrożeniem formularza hasła.

**Blocked by:** [01 — Pierwsze uruchomienie serwera i panelu administratora](01-pierwsze-uruchomienie.md)

**Historyjki ze [specyfikacji](../spec.md)** — 6–8, 10, 12–15, 18, 22, 27

## Kryteria akceptacji

- [ ] Po otwarciu bazy nieskonfigurowanej instancji serwer generuje losowy kod przez `node:crypto`. Kod jest ważny 15 minut. Do weryfikacji serwer przechowuje w pamięci skrót SHA-256 i termin ważności.
- [ ] Interaktywny terminal pokazuje kod i termin ważności. Prywatny plik z uprawnieniami `0600` pozwala odzyskać ten sam kod. Przy pracy w tle logi wskazują miejsce odczytu bez ujawniania kodu. Po wykorzystaniu lub wygaśnięciu kodu plik znika.
- [ ] Formularz na `/setup` wysyła pole `code` do `POST /api/setup/verify`. Serwer wymaga JSON, sprawdza pochodzenie żądania względem adresu aplikacji, ogranicza częstotliwość prób i porównuje skróty w stałym czasie.
- [ ] Prawidłowy kod wydaje na 10 minut cookie `setup_session` z `HttpOnly`, `SameSite=Lax`, ograniczeniem do hosta i `Secure` przy HTTPS. Status potwierdza `setupInProgress` tylko w tej przeglądarce. Sesja nie daje dostępu administratora.
- [ ] Błędny, wykorzystany lub wygasły kod nie nadaje uprawnień, również przy bezpośrednim wywołaniu API. Z dwóch równoczesnych prób użycia tego samego kodu dokładnie jedna może się udać.
- [ ] Po wygaśnięciu uprawnienia właściciel otrzymuje instrukcję odnowienia dostępu. Restart przed ukończeniem konfiguracji unieważnia stary kod i sesję konfiguracji oraz wydaje nowy kod. Błąd bazy uniemożliwia jego wydanie.
