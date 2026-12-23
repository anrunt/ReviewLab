# 02: Udostępnienie panelu przez Hono i obsługa publicznego adresu

Status: done

**Etap 2** — Udostępnienie panelu i potwierdzenie dostępu

**What to build:** Operator uruchamia zbudowany panel i API w jednym procesie. Użytkownik może wejść bezpośrednio na stronę panelu i odświeżyć ją pod publicznym adresem HTTPS, również gdy serwer pośredniczący przekazuje ruch do Hono po HTTP.

**Blocked by:** [01 — Pierwsze uruchomienie serwera i panelu administratora](01-pierwsze-uruchomienie.md)

**Historyjki ze [specyfikacji](../spec.md)** — 2, 3, 28, 30, 31

## Kryteria akceptacji

- [x] Po czystej instalacji można zbudować panel i uruchomić go wraz z API przez Hono bez działającego serwera Vite.
- [x] `HOST` i `PORT` określają adres nasłuchiwania, domyślnie `127.0.0.1` i `3000`. Zwalidowany `PUBLIC_URL` określa niezależny adres widoczny dla przeglądarki. Lokalnie domyślnym adresem Hono jest `http://localhost:3000`, a podczas pracy przez Vite używamy adresu Vite.
- [x] Ten sam zbudowany panel i odczyt statusu działają za serwerem pośredniczącym pod skonfigurowanym adresem HTTPS. Zmiana publicznej nazwy hosta nie wymaga przebudowania panelu.
- [x] Bezpośrednie wejście na trasę panelu i odświeżenie strony działają. Nieznana operacja pod `/api/` zwraca błąd API. Publiczne zasoby i dokument startowy nie zawierają prywatnych danych.
- [x] Hono ustawia nagłówki bezpieczeństwa. Nagłówki hosta i protokołu od niezaufanego klienta nie mogą zastąpić publicznego adresu ani osłabić zabezpieczeń HTTPS. Serwer uwzględnia informacje od proxy wyłącznie w zaufanej konfiguracji.

Konfiguracja Dockera, DNS, certyfikatów i Caddy pozostaje w zakresie wdrożenia Automatic Review.

## Comments

### 2026-12-21 — odbiór lokalny

- Czysta kopia źródeł na Node 26.15.1. Po `pnpm install --frozen-lockfile` i `pnpm build:web` polecenie `pnpm start` uruchomiło panel i JSON API na porcie 3000 bez Vite. Osobno sprawdzono `pnpm dev:app` pod `http://localhost:5173`.
- W Chromium odświeżono panel za lokalnym proxy TLS przekazującym ruch po HTTP do Hono na porcie 3302. Pod dwoma różnymi adresami HTTPS po zmianie `PUBLIC_URL` zadziałały ten sam build i odczyt statusu. Zmienione nagłówki hosta i protokołu nie zmieniały polityki HTTPS. Serwer odrzucił publiczne HTTP, adres z danymi logowania, podścieżką, parametrem i błędny URL.
- Bezpośrednie GET /setup zwróciło dokument aplikacji. Brakujący zasób zwrócił 404, a GET /api/unknown zwróciło 404 w JSON. Sprawdzono nagłówki bezpieczeństwa, oddzielenie katalogu danych od panelu i publiczne pliki buildu.
- Zintegrowane `pnpm check` przeszło (lint, typy i 47 testów). Zmiany lokalne, bez commita i PR-a.
