# 09: Rejestracja prywatnej GitHub App przez manifest

Status: ready-for-agent

**What to build:** Administrator wybiera konto osobiste lub organizację, zatwierdza rejestrację na GitHubie i wraca do panelu z zapisaną prywatną aplikacją tej instancji zgodnie z ADR-0003.

**Blocked by:** [04 — Pierwsze uruchomienie Hono i logowanie administratora](04-konfiguracja-administratora.md)

**Historyjki ze specyfikacji** — 11, 14

## Kryteria akceptacji

- [ ] Manifest wskazuje publiczny adres HTTPS webhooka tej instancji, zdarzenia `pull_request`, odczyt zawartości repozytorium oraz odczyt i zapis PR-ów.
- [ ] Serwer uznaje odpowiedź GitHuba tylko dla rozpoczętej przez administratora konfiguracji. Obca lub ponownie wykorzystana odpowiedź nie podmienia aplikacji.
- [ ] Serwer wymienia tymczasowy kod na dane GitHub App bez ręcznego kopiowania klucza i sekretu. Identyfikator aplikacji, klucz prywatny i sekret webhooka pozostają dostępne po restarcie i nie trafiają do komunikatów.
- [ ] Po rejestracji panel wskazuje potrzebę instalacji. Do czasu instalacji żadne repozytorium nie jest objęte review.
