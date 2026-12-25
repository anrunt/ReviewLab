# 06: Reset hasła administratora z hosta Dockera

Status: done

**What to build:** Administrator z dostępem do hosta odzyskuje panel po utracie hasła, bez kasowania danych i bez publicznego formularza resetu.

**Blocked by:** [05 — Uruchomienie serwera przez Docker Compose](05-docker-compose.md)

**Historyjki ze specyfikacji** — 7

## Kryteria akceptacji

- [x] Polecenie administracyjne `reset-password` działa przez Docker Compose w działającej usłudze `server`, również w sesji SSH.
- [x] Polecenie wymaga dwukrotnego podania nowego hasła bez wyświetlania znaków. Różne wartości lub anulowanie pozostawiają poprzednie hasło bez zmian.
- [x] Po sukcesie stare hasło i wszystkie dotychczasowe sesje przestają działać. Nowe hasło umożliwia logowanie również po restarcie.
- [x] Sprawdzono obie kolejności zakończenia logowania starym hasłem i resetu. Jeśli serwer zapisał sesję przed resetem, reset ją unieważnia. Jeśli reset zakończył się podczas weryfikacji starego hasła lub przed zapisem sesji, serwer odrzuca logowanie i nie wydaje sesji.
- [x] Reset zachowuje stan pierwszej konfiguracji, ustawienia integracji, zlecenia i dane review.

## Comments

Przed poprawką test `auth:reset-during-login` odtworzył wydanie sesji (204) po zmianie hasła. Po poprawce logowanie zwraca 401 bez ciasteczka. `auth:reset-after-login` potwierdza odwrotną kolejność i trwałość po restarcie. Przeszły `pnpm test auth:` (8/8), `pnpm test config:` (2/2), `pnpm test data-dir:` (3/3) i zintegrowane `pnpm check` z #26 (70/70, lint i typy).

Na wydzielonym wolumenie uruchomiono `docker compose exec server reset-password` lokalnie i przez SSH z terminalem. Oba wpisy pozostały ukryte. Niezgodność i Ctrl+C zachowały dostęp. Po zmianie wszystkie trzy sesje utraciły dostęp, stare hasło dało 401, a nowe 204 również po wymianie kontenera. Zapisane przykładowe pliki integracji i review zachowały sumy kontrolne, kontrolny rekord zlecenia pozostał w SQLite, a konfiguracja pozostała zamknięta. Użyto danych zastępczych, bo na tej gałęzi nie ma jeszcze kolejki z #11.

W przeglądarce T3 po resecie panel przeszedł do logowania, odrzucił stare hasło i przyjął nowe z polskimi znakami również po odtworzeniu kontenera. Przeglądarkę sprawdzono na lokalnym HTTP, a sesje HTTPS osobno z zaufanym na czas próby certyfikatem lokalnego Caddy. Status dotyczy odbioru zmian przed scaleniem.
