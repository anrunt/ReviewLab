# 05: Uruchomienie serwera przez Docker Compose

Status: done

**What to build:** Administrator uruchamia Review Lab w jednym kontenerze za własną obsługą HTTPS i może wymienić kontener bez ponownej konfiguracji.

**Blocked by:** [04 — Pierwsze uruchomienie Hono i logowanie administratora](04-konfiguracja-administratora.md)

**Historyjki ze specyfikacji** — 1, 3, 4

## Kryteria akceptacji

- [x] Podstawowy wariant Compose uruchamia serwer wraz z silnikiem review, zależnościami narzędzi odczytu i lokalnym SQLite. Nie wymaga zewnętrznej bazy ani procesu wykonującego zadania.
- [x] Na świeżym wdrożeniu administrator odczytuje kod na hoście i kończy konfigurację w przeglądarce przez własny adres HTTPS.
- [x] Trwały wolumen obejmuje konfigurację, dane uwierzytelniające, bazę zleceń i dane poszczególnych review. Wymiana kontenera z zachowaniem wolumenu pozostawia dane dostępne.
- [x] Instrukcja pozwala uruchomić wariant podstawowy i sprawdzić logowanie po odtworzeniu kontenera. Gotowy obraz wydania i wariant z Caddy obejmuje zadanie 26.

## Comments

`pnpm test config:` (2), `pnpm test data-dir:` (3) i `pnpm test auth:` (6) przeszły. Na świeżym wolumenie Compose sprawdzono serwer, SQLite, Git, ripgrep i prywatny `/data`. Przez lokalny reverse proxy HTTPS sprawdzono `/setup`, kod z hosta, ustawienie hasła, ciasteczko Secure, zachowanie sesji po `docker compose up -d --force-recreate --wait` i ponowne logowanie (204). Sprawdzenie HTTP bez ręcznego klikania w przeglądarce. Instrukcja: `docs/deployment.md`.

Zintegrowane zmiany #05, #07 i #09: `pnpm check` (lint, typy, 71/71 testów) i `pnpm build:web` przeszły. Status dotyczy odbioru implementacji, nie scalenia PR-a.
