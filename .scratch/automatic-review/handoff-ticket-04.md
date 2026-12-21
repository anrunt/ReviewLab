# Handoff: Automatic Review — Ticket 04 i architektura wdrożenia bez własnej domeny

> Ten dokument zawiera pełny kontekst, podjęte decyzje, wymagania użytkownika i docelowy przebieg techniczny wypracowany przed rozpoczęciem implementacji. Możesz przekazać go bezpośrednio kolejnemu agentowi jako pełny brief wejściowy.

---

## 1. Stan repozytorium i granice zadania

- **Repozytorium:** `/home/anrunt/Documents/CODING/ai-reviewer` (Review Lab)
- **Gałąź:** `feature/automatic-review` (commit `e4a166f`)
- **Stan roboczy:** czysty (`git status` bez zmian — żadne pliki nie zostały jeszcze zmodyfikowane ani utworzone).
- **Tracker:** `pnpm tracker validate` przechodzi (2 projekty, 60 ticketów).
- **Aktualny zakres pracy:** **wyłącznie Ticket 04** — `.scratch/automatic-review/issues/04-konfiguracja-administratora.md`.
  - Zależności `01`, `02`, `03` mają status `done`.
  - Ticket `04` ma status `ready-for-agent` i odblokowuje tickety `05`, `07`, `09` (żadnego z nich teraz nie implementujemy).

### Twarde zasady od użytkownika i z `AGENTS.md`
1. **Nie pisz kodu bez ostatecznej akceptacji planu zmian plik po pliku.** Najpierw przedstaw dokładną listę plików do utworzenia/zmiany dla Ticketu 04 (w tym ewentualną aktualizację `spec.md` i opisu ticketu 04) i poczekaj na zgodę użytkownika.
2. **ŻADNYCH NOWYCH TESTÓW na tym etapie.** Użytkownik wyraźnie zdecydował: najpierw pełna implementacja, dopiero później testy. Nie twórz plików `*.test.ts` ani infrastruktury testowej dla serwera/frontendu. Weryfikacja = ręczne sprawdzenie end-to-end + istniejące `pnpm check` + `pnpm tracker validate`.
3. **Bez commita, pusha i PR-a**, dopóki użytkownik wyraźnie o to nie poprosi.
4. **Styl kodu (`AGENTS.md`):**
   - Jawny przepływ sterowania, czytelny kod, abstrakcje tylko z konkretnym zyskiem.
   - Główne funkcje na górze pliku, helpery poniżej.
   - Preferuj wbudowane możliwości Node.js i używanych bibliotek zamiast dokładania zbędnych zależności.
   - Przestrzegaj ustalonej terminologii z `GLOSSARY.md` i istniejących ADR-ów (`docs/adr/0001`–`0005`).

---

## 2. Podjęte decyzje architektoniczne i technologiczne

### A. Struktura monorepo (zmiana względem pierwotnego `spec.md`)
Pierwotna specyfikacja (`.scratch/automatic-review/spec.md`) zakładała HTML generowany bezpośrednio przez Hono. Użytkownik podjął decyzję o wejściu od razu w docelowy frontend React, ponieważ panel będzie rozwijany w kolejnych ticketach (07, 09, 10, 12, 17, 20, 21, 25) oraz w przyszłości o bogatsze funkcje dashboardu (podgląd/anulowanie review, status systemu, edytor promptów itp.).

Docelowa struktura pakietów (już obsługiwana przez `pnpm-workspace.yaml` z `apps/*` i `packages/*`):

```text
apps/
├── cli/         # istniejące CLI deweloperskie (bez zmian)
├── server/      # NOWE: Hono API, SQLite, auth, sesje + serwowanie zbudowanego SPA
└── web/         # NOWE: React + Vite + TypeScript + TanStack Router + Tailwind CSS
packages/
└── reviewer/    # istniejący wspólny silnik review (bez zmian)
```

> **Uwaga dokumentacyjna:** Po akceptacji planu należy zaktualizować odpowiedni akapit w `.scratch/automatic-review/spec.md` i opis `.scratch/automatic-review/issues/04-konfiguracja-administratora.md` (z HTML generowanego przez Hono na SPA React + API Hono), **zachowując dotychczasowe kryteria akceptacji**.

### B. Stack technologiczny

| Warstwa | Wybrana technologia | Uwagi |
|---|---|---|
| Runtime | Node.js 25 (`v25.8.0`) | Wbudowane `node:sqlite` i `node:crypto` (Argon2id) |
| Backend HTTP | **Hono** + `@hono/node-server` | Nowe zależności w `apps/server`; w produkcji serwuje też zbudowane pliki z `apps/web/dist` |
| Baza danych | **`node:sqlite`** (`DatabaseSync`) | Bez ORM; plik `<DATA_DIR>/server.sqlite`, uprawnienia `0600` |
| Hashowanie hasła | **`node:crypto` — Argon2id** | Rekomendacja OWASP, brak zewnętrznych natywnych zależności |
| Cookies / CSRF / Nagłówki | Wbudowane helpery i middleware **Hono** | Cookie Helper, CSRF Middleware, Secure Headers |
| Walidacja | **Zod 4** | Już obecny w repozytorium |
| Frontend | **React + TypeScript + Vite** | `apps/web`; w trybie dev proxy `/api` z Vite do Hono |
| Routing frontendu | **TanStack Router** | Routing oparty na plikach (plugin Vite + generowany `routeTree.gen.ts`); **sam TanStack Router, NIE TanStack Start** (serwerem jest Hono) |
| Stylowanie | **Tailwind CSS** | Bez ciężkiego design systemu na start |
| Pobieranie danych w UI | Zwykły **`fetch`** | TanStack Query / Zustand / React Hook Form odłożone do momentu realnej potrzeby |
| Komunikacja i sesja | **HTTP JSON API + `HttpOnly` cookies** | Bez JWT i bez `localStorage` |
| Język panelu | **Angielski** | Zgodnie ze `spec.md`; bez atrap przyszłych sekcji |

> **Ważne dla `pnpm check` / TypeScript / oxlint:** Sprawdź root `tsconfig.json` (`include: ["apps/*/**/*.ts", ...]`, `types: ["node"]`, brak `jsx` / `.tsx`!) oraz `.oxlintrc.json` — dla `apps/web` potrzebna będzie poprawna konfiguracja TS dla React/DOM/JSX (`.tsx`), uwzględnienie generowanego `routeTree.gen.ts` i upewnienie się, że `pnpm check` przechodzi bez błędów.

---

## 3. Ustalony przepływ pierwszej konfiguracji (One-Time Setup Link + Plik)

Wypracowano hybrydowy wzorzec łączący **PocketBase** (klikalny jednorazowy link z tokenem w fragmencie URL) i **Jenkins** (trwały plik z kodem o uprawnieniach `0600`).

### Krok 1: Start nieskonfigurowanego serwera
Gdy `apps/server` startuje i tabela `administrator` w `server.sqlite` jest pusta:
1. Serwer generuje kryptograficznie losowy kod (`crypto.randomBytes`, wysoka entropia, czytelny format np. `XXXX-XXXX-XXXX-XXXX` bez mylących znaków `0/O/1/I`).
2. W pamięci / SQLite trzyma **tylko hash SHA-256** kodu i czas wygaśnięcia (`expiresAt = now + 15 minut`).
3. Zapisuje kod i pełny link w pliku `<DATA_DIR>/setup-code` z uprawnieniami **`0600`** (dodaj `setup-code` do `.gitignore`).
4. **Wyświetlanie w terminalu vs logi Dockera:**
   - W **interaktywnym terminalu** (`process.stdout.isTTY`) wypisuje gotowy link i kod:
     ```text
     Review Lab is ready for initial setup.

     Open this one-time link in your browser (expires in 15 minutes):
     https://203-0-113-10.sslip.io/setup#code=XXXX-XXXX-XXXX-XXXX

     Or open https://203-0-113-10.sslip.io/setup and enter code: XXXX-XXXX-XXXX-XXXX
     A copy is saved at: ~/.local/share/reviewLab/setup-code
     ```
   - W trybie **nieinteraktywnym** (np. tło / Docker `up -d`) **NIE wypisuje samego sekretnego kodu na stdout**, żeby nie został w historii logów Dockera — wypisuje wyłącznie informację o ścieżce pliku (i docelowo w tickecie 05 komendę `docker compose exec server setup-code`).
5. Odnowienie wygasłego kodu (gdy instancja nadal nie jest skonfigurowana): **restart serwera** generuje nowy 15-minutowy kod i nadpisuje plik `setup-code`.
6. Jeśli instancja **jest już skonfigurowana** (istnieje rekord w `administrator`): serwer **nigdy więcej** nie generuje kodu, usuwa ewentualny stary plik `setup-code`, a wszystkie endpointy `/api/setup/*` są trwale zablokowane.

### Krok 2: Dlaczego fragment URL `#code=...`, a nie `?code=...`?
- **Fragment URL (`#...`) nigdy nie jest wysyłany przez przeglądarkę w żądaniu `GET` do serwera.** Dzięki temu jednorazowy kod nie trafia do logów dostępu Caddy / Nginx / Tailscale ani do nagłówka `Referer`.
- Frontend React na `/setup`:
  1. Sprawdza `window.location.hash` (np. `#code=...`).
  2. Natychmiast czyści pasek adresu przez `window.history.replaceState(null, "", "/setup")`.
  3. Automatycznie wysyła `POST /api/setup/verify` z `{ code }` w body JSON (over HTTPS).
  4. Jeśli użytkownik wszedł na gołe `/setup` bez `#code=...` (lub weryfikacja automatyczna nie przeszła), pokazuje czysty formularz do ręcznego wpisania kodu.

### Krok 3: Weryfikacja kodu i ustawienie hasła (odporność na race condition)
1. **`POST /api/setup/verify`** (`{ code }`):
   - Podlega **rate limitingowi**.
   - Weryfikuje: brak skonfigurowanego admina, istnienie aktywnego kodu, niewygaśnięcie, porównanie hasha w stałym czasie (`crypto.timingSafeEqual`).
   - Natychmiast **unieważnia kod** i usuwa plik `<DATA_DIR>/setup-code`.
   - Wydaje krótkotrwałe (np. 10 min) cookie `HttpOnly` (`setup_session`), zapisane po stronie serwera, uprawniające wyłącznie tę przeglądarkę do kroku `/setup/password`.
2. **`POST /api/setup/password`** (`{ password, confirmPassword }`):
   - Wymaga ważnego cookie `setup_session`.
   - Waliduje hasło: **minimum 15 znaków**, zgodność potwierdzenia.
   - Hashuje hasło przez **Argon2id** (`node:crypto`).
   - W **atomowej transakcji SQLite** wstawia rekord do tabeli `administrator` z twardym ograniczeniem na dokładnie 1 wiersz (`id INTEGER PRIMARY KEY CHECK (id = 1)`). Przy dwóch równoczesnych żądaniach baza gwarantuje, że tylko jedno może się udać.
   - Unieważnia `setup_session`, tworzy od razu normalną sesję administratora (ważność **24h**, hash ID sesji w tabeli `sessions`, cookie `HttpOnly`, `SameSite=Lax`, `Secure` gdy `PUBLIC_URL` zaczyna się od `https://`).
   - Frontend przekierowuje na `/` (zalogowany panel).

---

## 4. Kontrakt API, trasy i reguły bezpieczeństwa (Ticket 04)

### Zmienne środowiskowe (źródło prawdy runtime)
- `PUBLIC_URL` — publiczny adres aplikacji (domyślnie `http://localhost:3000`; w produkcji np. `https://203-0-113-10.sslip.io`, `https://review.example.com`, `https://my-vps.tailnet.ts.net`). Używany do:
  - generowania linku startowego `${PUBLIC_URL}/setup#code=...`,
  - weryfikacji `Origin` w ochronie CSRF,
  - decyzji o fladze `Secure` dla cookies (aktywna, gdy `PUBLIC_URL` to `https://`),
  - w przyszłych ticketach do manifestu GitHub App i linków do raportów.
- `HOST` — adres nasłuchiwania (domyślnie `127.0.0.1` dla lokalnego rozwoju; `0.0.0.0` w kontenerze).
- `PORT` — port nasłuchiwania (domyślnie `3000`).
- `DATA_DIR` — katalog danych (domyślnie `getDataDir()` z `packages/reviewer/src/auth.ts`, czyli `~/.local/share/reviewLab`).

### Przechowywanie danych (zgodnie z ADR-0002)
```text
<DATA_DIR>/
├── auth.json          # istniejące (OpenAI OAuth)
├── installation-id    # istniejące
├── server.sqlite      # NOWE (uprawnienia 0600): tabele `administrator` i `sessions`
├── setup-code         # NOWE (tymczasowy plik 0600, usuwany po użyciu/wygaśnięciu)
└── reviews/           # istniejące
```
- **Krytyczna reguła bezpieczeństwa:** Błąd otwarcia lub odczytu istniejącego pliku `server.sqlite` **musi zatrzymać uruchomienie serwera**. Nigdy nie wolno interpretować uszkodzonej/nieczytelnej bazy jako świeżej, nieskonfigurowanej instancji.
- **Sesje:**
  - Losowy identyfikator sesji w cookie `HttpOnly`, w SQLite trzymany wyłącznie jego hash (SHA-256) + `expires_at`.
  - Ważność: **24 godziny**.
  - Przetrwają restart serwera (bo są w SQLite), dopóki nie wygasną lub administrator się nie wyloguje.
  - Wspólny middleware autoryzacji Hono dla chronionych endpointów (będzie używany przez tickety 07 i 09).

### Endpointy HTTP (`apps/server`)
- `GET /api/auth/status` — zwraca stan instancji i bieżącej przeglądarki (`{ configured, authenticated, setupInProgress }`) bez ujawniania sekretów.
- `POST /api/setup/verify` — weryfikacja jednorazowego kodu, wydanie `setup_session`.
- `POST /api/setup/password` — zapis hasła administratora, zamknięcie setupu, zalogowanie.
- `POST /api/login` — logowanie hasłem (rate limiting, Argon2id, wydanie 24h sesji).
- `POST /api/logout` — wymaga sesji (lub bezpiecznie czyści bieżącą), usuwa sesję z SQLite, czyści cookie.
- Serwowanie statycznego SPA z `apps/web/dist` (z fallbackiem na `index.html` dla tras frontendowych, ale **nie** dla `/api/*`).

### Widoki React (`apps/web` — TanStack Router)
Struktura tras:
```text
routes/
├── __root.tsx
├── setup/
│   ├── index.tsx         # /setup (auto-odczyt #code=... lub formularz kodu)
│   └── password.tsx      # /setup/password (ustawienie i potwierdzenie hasła)
├── login.tsx             # /login (obsługa opcjonalnego parametru redirect na przyszły ticket 20)
└── _authenticated/
    ├── route.tsx         # layout sprawdzający sesję w beforeLoad
    └── index.tsx         # / (prosty panel administratora + przycisk Log out)
```
Dodatkowe zasady ochrony w `apps/server`:
- Rate limiting na `POST /api/setup/verify` i `POST /api/login`.
- Ochrona CSRF (Hono CSRF middleware dopasowane do `PUBLIC_URL`).
- Nagłówki bezpieczeństwa (Hono Secure Headers).
- Obsługa pracy za reverse proxy (respektowanie `PUBLIC_URL` i zaufanego `X-Forwarded-Proto`).
- Komunikaty błędów nigdy nie ujawniają kodów, tokenów, hashy ani ścieżek wewnętrznych.

---

## 5. Architektura hostowania bez własnej domeny (kontekst dla Ticketów 05 i 26)

Na podstawie analizy 14 popularnych projektów self-hosted (m.in. Coolify, Dokploy, PocketBase, n8n, Uptime Kuma, Home Assistant, Portainer, Jenkins, Gitea, Open WebUI, code-server, Umami, CapRover, Nextcloud AIO + boty GitHub App: Atlantis, Qodo PR-Agent) ustalono docelowy model wdrożenia na VPS-ie — **w pełni zgodny z `ADR-0003`** (każda instancja ma prywatną GitHub App, zero centralnego serwera proxy).

**Dlaczego aplikacja w tickecie 04 jest niezależna od wariantu hostowania:**
`apps/server` czyta wyłącznie `PUBLIC_URL` z `.env` / zmiennych środowiskowych. Dzięki temu ten sam serwer bez przeróbek zadziała we wszystkich trzech ścieżkach wdrożenia:

### Ścieżka 1 (domyślna, zero domeny na VPS-ie — Tickety 05 & 26)
- Użytkownik uruchamia interaktywny kreator/skrypt w terminalu na VPS-ie (który generuje `.env`, ponieważ `.env` pozostaje trwałym źródłem prawdy dla restartów i aktualizacji Dockera).
- Kreator pyta: *„Masz własną domenę? Wpisz ją albo wciśnij Enter dla automatycznego HTTPS przez `sslip.io`”*.
- Po wciśnięciu Enter:
  1. Wykrywa publiczne IPv4 VPS-a (np. `api.ipify.org` z fallbackiem) i waliduje, że nie jest to adres prywatny/CGNAT.
  2. Zamienia `203.0.113.10` na `203-0-113-10.sslip.io` (brak rejestracji — `sslip.io` dynamicznie zwraca rekord A w DNS).
  3. Zapisuje `PUBLIC_URL=https://203-0-113-10.sslip.io` oraz `CADDY_HOST=203-0-113-10.sslip.io` do `.env`.
  4. Startuje Docker Compose z kontenerem **Caddy** (`caddy_data` na trwałym wolumenie, wymagane otwarte porty 80/443).
  5. Caddy przez ACME pobiera prawdziwy certyfikat TLS z **Let's Encrypt** (a w razie rate-limitu `sslip.io` automatycznie używa wbudowanego fallbacku na **ZeroSSL**).
  6. Skrypt wyświetla użytkownikowi gotowy klikalny link z jednorazowym tokenem (`https://203-0-113-10.sslip.io/setup#code=...`).
- Na standardowych VPS-ach IPv4 jest stałe przez całe życie maszyny (wyjątki: migracja na nowy VPS, AWS EC2 bez Elastic IP, domowy internet).

### Ścieżka 2 (własna domena na VPS-ie)
- Użytkownik wpisuje swoją domenę (np. `review.example.com`) w kreatorze lub w `.env`. Caddy pobiera certyfikat dla tej domeny.

### Ścieżka 3 (istniejące reverse proxy lub Tailscale Funnel — np. serwer w domu za NAT-em)
- Użytkownik uruchamia podstawowy wariant Compose bez Caddy, ustawia `PUBLIC_URL=https://<maszyna>.<tailnet>.ts.net` (lub swój adres proxy) w `.env`, a kontener `server` słucha lokalnie (np. `127.0.0.1:3000`).

### Odczyt kodu w kontenerze (Ticket 05)
- Komenda np. `docker compose exec server setup-code` wypisuje aktualny link i pozostały czas ważności w terminalu SSH użytkownika (odczytując plik `<DATA_DIR>/setup-code`), bez wycieku kodu do logów Dockera.

### Czego NIE zmieniamy w pozostałych ticketach
- **Ticket 06** — reset hasła komendą na hoście Dockera (unieważnienie sesji).
- **Ticket 07 & 08** — połączenie OpenAI (OAuth ChatGPT + tymczasowy tunel SSH przez `npx` z komputera użytkownika na VPS).
- **Ticket 09+** — GitHub App Manifest, instalacja, webhooki, kolejka, raporty.

---

## 6. Kryteria akceptacji Ticketu 04 (do spełnienia i weryfikacji)

Z `.scratch/automatic-review/issues/04-konfiguracja-administratora.md`:
- [ ] Przed konfiguracją osoba znająca wyłącznie publiczny adres nie może ustawić hasła, podłączyć integracji ani korzystać z panelu.
- [ ] Krótkotrwały kod można odczytać na serwerze. Wygasły, błędny lub wykorzystany kod nie pozwala dokończyć konfiguracji.
- [ ] Po ustawieniu hasła administrator może się zalogować. Chronione strony i operacje wymagają ważnej sesji.
- [ ] Restart zachowuje konfigurację w trwałym magazynie danych i nie przywraca możliwości przejęcia instancji przez pierwszą konfigurację.

---

## 7. Następny krok dla nowego agenta

1. Zapoznaj się krótko z `AGENTS.md`, `GLOSSARY.md`, `docs/adr/0002-protect-credentials-and-conversations.md`, `docs/adr/0004-reviewer-workspace.md`, `package.json`, `tsconfig.json` i `.oxlintrc.json`.
2. Przygotuj **konkretny plan zmian plik po pliku dla Ticketu 04** (`apps/server`, `apps/web`, root `package.json`, `.gitignore`, konfiguracja TS/oxlint/build dla React + TanStack Router oraz aktualizacja opisu panelu w `spec.md` i tickecie `04`).
3. **Poproś użytkownika o ostateczną zgodę przed napisaniem jakiegokolwiek kodu.**
4. Po zgodzie wykonaj implementację Ticketu 04 (bez pisania nowych testów, bez commita/pusha/PR), zweryfikuj ręcznie wszystkie kryteria akceptacji + `pnpm check` + `pnpm tracker validate` i zaktualizuj status ticketu 04 dopiero po pozytywnej weryfikacji.
