# 05: Uruchomienie serwera przez Docker Compose

Status: ready-for-agent

**What to build:** Administrator uruchamia Review Lab w jednym kontenerze za własną obsługą HTTPS i może wymienić kontener bez ponownej konfiguracji.

**Blocked by:** [04 — Pierwsze uruchomienie Hono i logowanie administratora](04-konfiguracja-administratora.md)

**Historyjki ze specyfikacji** — 1, 3, 4

## Kryteria akceptacji

- [ ] Podstawowy wariant Compose uruchamia serwer wraz z silnikiem review, zależnościami narzędzi odczytu i lokalnym SQLite. Nie wymaga zewnętrznej bazy ani procesu wykonującego zadania.
- [ ] Na świeżym wdrożeniu administrator odczytuje kod na hoście i kończy konfigurację w przeglądarce przez własny adres HTTPS.
- [ ] Trwały wolumen obejmuje konfigurację, dane uwierzytelniające, bazę zleceń i dane poszczególnych review. Wymiana kontenera z zachowaniem wolumenu pozostawia dane dostępne.
- [ ] Instrukcja pozwala uruchomić wariant podstawowy i sprawdzić logowanie po odtworzeniu kontenera. Gotowy obraz wydania i wariant z Caddy obejmuje zadanie 26.
