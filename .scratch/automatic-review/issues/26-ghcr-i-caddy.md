# 26: Dystrybucja obrazu przez GHCR i wdrożenie z Caddy

Status: done

**What to build:** Administrator pobiera gotowy obraz Review Lab z GitHub Container Registry i wybiera wdrożenie za własną obsługą HTTPS albo wariant Compose z Caddy na nowym VPS-ie.

**Blocked by:** [05 — Uruchomienie serwera przez Docker Compose](05-docker-compose.md)

**Historyjki ze specyfikacji** — 1, 2, 3, 4

## Kryteria akceptacji

- [x] Proces wydania zapewnia obraz serwera z silnikiem review pod tagiem konkretnej wersji oraz tagiem `latest`. Instrukcja wyjaśnia wybór wersji.
- [x] Oba warianty Compose pozwalają uruchomić usługę z gotowego obrazu bez klonowania repozytorium, instalowania pnpm i samodzielnego budowania aplikacji.
- [x] Wariant podstawowy współpracuje z istniejącą obsługą HTTPS. Wariant rozszerzony uruchamia Caddy, który obsługuje HTTPS oraz certyfikaty dla skonfigurowanej domeny.
- [x] Administrator zna wymagania dotyczące domeny, konfiguracji i publicznego adresu webhooka. Konfiguracja HTTPS nie wystawia publicznie lokalnego portu powrotnego OpenAI.
- [x] W obu wariantach można ukończyć konfigurację w przeglądarce i po wymianie kontenera z zachowaniem wolumenu ponownie zalogować się do tej samej instancji.

## Comments

Przeszły `pnpm test config:` (2/2), zintegrowane `pnpm check` z #6 (70/70, lint i typy), `docker compose config` dla obu wariantów i weryfikacja schematu workflow. Lokalny `actionlint` nie rozpoznaje [queue: max](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#example-queueing-multiple-pending-runs). Po pominięciu wyłącznie tego komunikatu nie zgłosił innych błędów.

Zbudowano obrazy linux/amd64 i linux/arm64 (ARM pod emulacją), sprawdzono serwer, Git i ripgrep. Polecenia Buildx z workflow złożyły manifest z obu architektur w lokalnym rejestrze. Wersja i `latest` miały identyczny digest. Sprawdzono odrzucenie niepoprawnych tagów, pominięcie starszego wydania i propagację błędu API. Zapytanie do GitHuba przy braku najnowszego wydania poprawnie pominęło aktualizację `latest`.

W oddzielnych katalogach uruchomiono oba pliki Compose z lokalnym adresem rejestru i publicznymi portami ograniczonymi do loopback. Za istniejącym proxy i za dołączonym Caddy sprawdzono HTTPS z lokalnym urzędem certyfikacji, konfigurację, sesje i ponowne logowanie po `docker compose up -d --force-recreate --wait`. Caddy przekierował HTTP na HTTPS (308), zachował certyfikat, a port 1455 pozostał na 127.0.0.1. T3 nie ufał lokalnemu certyfikatowi, więc w przeglądarce osobno powtórzono konfigurację, wymianę kontenera, wylogowanie i logowanie przez lokalny HTTP w obu wariantach.

Odbiór dotyczy implementacji przed scaleniem. Nie uruchamiano publicznego wydania. Publikacja w GHCR, widoczność pakietu i uzyskanie certyfikatu dla publicznej domeny pozostają do sprawdzenia przy wdrożeniu.
