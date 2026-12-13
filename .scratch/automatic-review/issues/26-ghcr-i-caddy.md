# 26: Dystrybucja obrazu przez GHCR i wdrożenie z Caddy

Status: ready-for-agent

**What to build:** Administrator pobiera gotowy obraz Review Lab z GitHub Container Registry i wybiera wdrożenie za własną obsługą HTTPS albo wariant Compose z Caddy na nowym VPS-ie.

**Blocked by:** [05 — Uruchomienie serwera przez Docker Compose](05-docker-compose.md)

**Historyjki ze specyfikacji** — 1, 2, 3, 4

## Kryteria akceptacji

- [ ] Proces wydania zapewnia obraz serwera z silnikiem review pod tagiem konkretnej wersji oraz tagiem `latest`. Instrukcja wyjaśnia wybór wersji.
- [ ] Oba warianty Compose pozwalają uruchomić usługę z gotowego obrazu bez klonowania repozytorium, instalowania pnpm i samodzielnego budowania aplikacji.
- [ ] Wariant podstawowy współpracuje z istniejącą obsługą HTTPS. Wariant rozszerzony uruchamia Caddy, który obsługuje HTTPS oraz certyfikaty dla skonfigurowanej domeny.
- [ ] Administrator zna wymagania dotyczące domeny, konfiguracji i publicznego adresu webhooka. Konfiguracja HTTPS nie wystawia publicznie lokalnego portu powrotnego OpenAI.
- [ ] W obu wariantach można ukończyć konfigurację w przeglądarce i po wymianie kontenera z zachowaniem wolumenu ponownie zalogować się do tej samej instancji.
