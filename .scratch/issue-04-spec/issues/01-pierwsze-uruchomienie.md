# 01: Pierwsze uruchomienie serwera i panelu administratora

Status: done

**Etap 1** — Pierwsza działająca aplikacja

**What to build:** Właściciel uruchamia Review Lab lokalnie bez domeny i widzi w anglojęzycznym panelu, czy instancja wymaga pierwszej konfiguracji. Panel odczytuje rzeczywisty stan serwera. Dostęp do konta OpenAI ani GitHuba nie jest potrzebny.

**Blocked by:** None (can start immediately)

**Historyjki ze [specyfikacji](../spec.md)** — 1, 4, 5, 29, 31, 32

## Kryteria akceptacji

- [x] Po czystej instalacji zależności w monorepo pnpm można uruchomić lokalnie Hono na Node.js i responsywny panel React z TypeScript, Vite, TanStack Routerem i Tailwind CSS.
- [x] Vite odświeża panel po zmianach i przekazuje żądania API do Hono. Przeglądarka korzysta z jednego adresu. Konfiguracja środowiska jest walidowana przez Zod 4.
- [x] Serwer otwiera rzeczywistą bazę przez `node:sqlite` w katalogu wskazanym przez `DATA_DIR`, domyślnie w dotychczasowym katalogu danych Review Lab. Kolejny start otwiera tę samą bazę. Baza otrzymuje uprawnienia `0600` przed otwarciem, a pliki pomocnicze są chronione zgodnie z ADR-0002.
- [x] `GET /api/auth/status` zwraca stan instancji w `configured` i stan bieżącej przeglądarki w `authenticated` i `setupInProgress`. Na świeżej instancji wszystkie trzy wartości są fałszywe, a panel informuje o potrzebie konfiguracji. Odpowiedź nie zawiera sekretów ani wewnętrznych ścieżek.
- [x] Nieczytelna, uszkodzona lub nierozpoznana istniejąca baza zatrzymuje start z czytelnym komunikatem. Jeśli nie można pobrać statusu, panel sygnalizuje błąd i nie przyznaje dostępu ani prawa do konfiguracji.
- [x] Na czystym checkoutcie generowanie tras działa przed sprawdzaniem typów. Istniejące `pnpm check` obejmuje oba pakiety, w tym komponenty React. Dotychczasowe uruchamianie CLI i dostęp do danych review pozostają bez zmian.

## Comments

### 2026-12-21 — odbiór lokalny

- Node.js 26.15.1 i pnpm 12.10.1. W czystej kopii źródeł bez `node_modules`, `.env` i wygenerowanych tras przeszły `pnpm install --frozen-lockfile`, `pnpm typecheck` i `pnpm build:web`. Generator utworzył `routeTree.gen.ts` przed kontrolą typów panelu.
- `pnpm dev:app` uruchomiło Hono i Vite. Sprawdzono też `pnpm dev:server` oraz `pnpm dev:web`. Chromium pokazał „Setup required” na świeżej instancji, również przy szerokości 320 px. Zmiana tekstu komponentu pojawiła się w otwartej karcie przez HMR. Proxy działało z portem domyślnym i z `PORT=3217`. Serwer odrzucił `PORT=70000`.
- Bezpośrednie i przekazane przez Vite `GET /api/auth/status` zwróciły HTTP 200 i tylko trzy pola o wartości `false`. Po ręcznym dodaniu rekordu administratora w izolowanej bazie tylko `configured` zmieniło się na `true`. Panel pokazał „Setup complete”. Nowy proces odczytał ten sam stan z tego samego pliku.
- Sprawdzono osobny `DATA_DIR` i domyślną ścieżkę w tymczasowym katalogu domowym. Katalog miał tryb `0700`, a baza `0600`. Przy ponownym otwarciu serwer przywrócił `0600` na bazie oraz istniejących plikach WAL i SHM z trybem `0644`.
- Nieczytelny plik, pusty plik, uszkodzone dane i obca baza SQLite zatrzymały start z kodem wyjścia 1. Po wymuszeniu błędu odczytu odpowiedź HTTP 500 nie ujawniła szczegółów bazy. Zarówno po tym błędzie, jak i po zatrzymaniu Hono przycisk „Check again” pokazał „Status unavailable” bez dostępu do konfiguracji.
- Przeszły `pnpm dev --help`, `pnpm test review:success`, `pnpm test review:crash-after-report` oraz zintegrowane `pnpm check` (lint, typy obu aplikacji i 47 testów). Weryfikacja panelu i API była ręczna. Zmiany lokalne, bez commita i PR-a.
