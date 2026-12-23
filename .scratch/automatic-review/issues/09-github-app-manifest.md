# 09: Rejestracja prywatnej GitHub App przez manifest

Status: done

**What to build:** Administrator wybiera konto osobiste lub organizację, zatwierdza rejestrację na GitHubie i wraca do panelu z zapisaną prywatną aplikacją tej instancji zgodnie z ADR-0003.

**Blocked by:** [04 — Pierwsze uruchomienie Hono i logowanie administratora](04-konfiguracja-administratora.md)

**Historyjki ze specyfikacji** — 11, 14

## Kryteria akceptacji

- [x] Manifest wskazuje publiczny adres HTTPS webhooka tej instancji, zdarzenia `pull_request`, odczyt zawartości repozytorium oraz odczyt i zapis PR-ów.
- [x] Serwer uznaje odpowiedź GitHuba tylko dla rozpoczętej przez administratora konfiguracji. Obca lub ponownie wykorzystana odpowiedź nie podmienia aplikacji.
- [x] Serwer wymienia tymczasowy kod na dane GitHub App bez ręcznego kopiowania klucza i sekretu. Identyfikator aplikacji, klucz prywatny i sekret webhooka pozostają dostępne po restarcie i nie trafiają do komunikatów.
- [x] Po rejestracji panel wskazuje potrzebę instalacji. Do czasu instalacji żadne repozytorium nie jest objęte review.

## Comments

`pnpm test github-app:` (5/5) oraz `pnpm test auth:` (6/6): konto osobiste i organizacja, HTTPS, sesja, odrzucenie obcych i powtórzonych odpowiedzi, migracja SQLite v2 → v3 oraz odczyt danych aplikacji po restarcie. Wymiana kodu przez Octokit z kontrolowaną odpowiedzią HTTP. Sprawdzono też manifest organizacji w Dockerze za lokalnym reverse proxy HTTPS. Nie rejestrowano rzeczywistej aplikacji; instalacja jest w #10.

Zintegrowane zmiany #05, #07 i #09: `pnpm check` (lint, typy, 71/71 testów) i `pnpm build:web` przeszły. Status dotyczy odbioru implementacji, nie scalenia PR-a.
