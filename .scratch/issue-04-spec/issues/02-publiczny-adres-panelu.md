# 02: Udostępnienie panelu przez Hono i obsługa publicznego adresu

Status: ready-for-agent

**Etap 2** — Udostępnienie panelu i potwierdzenie dostępu

**What to build:** Operator uruchamia zbudowany panel i API w jednym procesie. Użytkownik może wejść bezpośrednio na stronę panelu i odświeżyć ją pod publicznym adresem HTTPS, również gdy serwer pośredniczący przekazuje ruch do Hono po HTTP.

**Blocked by:** [01 — Pierwsze uruchomienie serwera i panelu administratora](01-pierwsze-uruchomienie.md)

**Historyjki ze [specyfikacji](../spec.md)** — 2, 3, 28, 30, 31

## Kryteria akceptacji

- [ ] Po czystej instalacji można zbudować panel i uruchomić go wraz z API przez Hono bez działającego serwera Vite.
- [ ] `HOST` i `PORT` określają adres nasłuchiwania, domyślnie `127.0.0.1` i `3000`. Zwalidowany `PUBLIC_URL` określa niezależny adres widoczny dla przeglądarki. Lokalnie domyślnym adresem Hono jest `http://localhost:3000`, a podczas pracy przez Vite używamy adresu Vite.
- [ ] Ten sam zbudowany panel i odczyt statusu działają za serwerem pośredniczącym pod skonfigurowanym adresem HTTPS. Zmiana publicznej nazwy hosta nie wymaga przebudowania panelu.
- [ ] Bezpośrednie wejście na trasę panelu i odświeżenie strony działają. Nieznana operacja pod `/api/` zwraca błąd API. Publiczne zasoby i dokument startowy nie zawierają prywatnych danych.
- [ ] Hono ustawia nagłówki bezpieczeństwa. Nagłówki hosta i protokołu od niezaufanego klienta nie mogą zastąpić publicznego adresu ani osłabić zabezpieczeń HTTPS. Serwer uwzględnia informacje od proxy wyłącznie w zaufanej konfiguracji.

Konfiguracja Dockera, DNS, certyfikatów i Caddy pozostaje w zakresie wdrożenia Automatic Review.
