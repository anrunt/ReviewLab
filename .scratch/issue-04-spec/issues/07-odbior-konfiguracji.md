# 07: Weryfikacja kompletnej konfiguracji i odzyskiwania dostępu po przerwaniu

Status: ready-for-agent

**Etap 5** — Integracja i odbiór

**What to build:** Właściciel może przejść od czystej instalacji do zalogowanego panelu obiema metodami i bezpiecznie wrócić po przerwaniu pracy. Przygotuj instrukcję lokalnego uruchomienia, usuń wykryte problemy integracyjne w zakresie tej specyfikacji i zapisz wyniki ręcznego odbioru bez sekretów.

**Blocked by:** [04 — Automatyczna konfiguracja przez jednorazowy link](04-jednorazowy-link.md), [06 — Logowanie, wylogowanie i ochrona panelu](06-logowanie-i-wylogowanie.md)

**Historyjki ze [specyfikacji](../spec.md)** — 1–32

## Kryteria akceptacji

- [ ] Instrukcja pozwala po czystej instalacji uruchomić panel przez Vite i z produkcyjnego buildu przez Hono, skonfigurować adres oraz katalog danych, odzyskać aktywny kod i odnowić wygasły kod przed utworzeniem administratora. Dotychczasowe CLI nadal działa.
- [ ] Na dwóch świeżych instancjach z odizolowanymi katalogami danych i prawdziwym SQLite potwierdzono konfigurację przez link oraz ręcznie. Za proxy HTTPS link prowadzi do właściwego hosta, odświeżenie trasy działa, a prywatne cookies zachowują zabezpieczenia.
- [ ] Przy starcie interaktywnym właściciel widzi link i kod, a przy starcie w tle odzyskuje je z prywatnego pliku. Zwykłe logi i odpowiedzi błędów nie zawierają sekretów. Po zużyciu lub wygaśnięciu kodu plik znika.
- [ ] W dwóch niezależnych przeglądarkach i bezpośrednio przez HTTP sprawdzono odrzucenie kodu błędnego, zużytego i wygasłego, ograniczanie prób, brak dostępu bez uprawnień, zmienione cookie i żądania z obcego źródła.
- [ ] Restart przed potwierdzeniem kodu i po jego potwierdzeniu unieważnia wcześniejsze uprawnienia. Sprawdzono wygaśnięcie kodu po 15 minutach, sesji konfiguracji po 10 minutach oraz możliwość poprawienia hasła w ważnej sesji.
- [ ] Przy równoczesnym użyciu kodu oraz przy równoczesnym zapisie dwóch różnych haseł w jednej sesji tylko jedna próba na każdym etapie kończy się powodzeniem. Po wylogowaniu działa wyłącznie zapisane hasło.
- [ ] Po przerwaniu procesu po zapisie administratora pierwsza konfiguracja pozostaje zamknięta. Ważna sesja działa po restarcie do pierwotnego terminu. Wylogowanie i upływ 24 godzin odbierają dostęp również posiadaczowi kopii cookie.
- [ ] Na odizolowanej kopii danych nieczytelna lub uszkodzona baza zatrzymuje start przed wydaniem kodu. Po przywróceniu prawidłowych danych administrator może zalogować się dotychczasowym hasłem.
- [ ] Po usunięciu problemów integracyjnych ponownie sprawdzono dotknięte przebiegi. Zapisano wyniki ręcznej weryfikacji, budowania panelu, istniejącego `pnpm check` i `pnpm tracker validate`. Nie dodano testów automatycznych ani infrastruktury testowej.

Odbiór dotyczy pierwszej konfiguracji i sesji. Reset zapomnianego hasła, przygotowanie infrastruktury VPS i integracje mają osobne tickety w Automatic Review.
