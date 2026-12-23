# 06: Logowanie, wylogowanie i ochrona panelu

Status: done

**Etap 4** — Codzienny dostęp administratora

**What to build:** Administrator wraca do skonfigurowanej instancji, loguje się samym hasłem i może zakończyć bieżącą sesję. Panel i serwer chronią dane i operacje również przy wejściu przez bezpośredni adres lub po restarcie.

**Blocked by:** [05 — Ustawienie hasła i utworzenie administratora](05-utworzenie-administratora.md)

**Historyjki ze [specyfikacji](../spec.md)** — 20–28

## Kryteria akceptacji

- [x] Formularz na `/login` wymaga wyłącznie hasła. `POST /api/login` sprawdza zapisane hasło i wydaje nową sesję administratora na 24 godziny. Błędne hasło nie daje sesji, a seria prób podlega ograniczeniu.
- [x] Na skonfigurowanej instancji obie strony konfiguracji prowadzą do logowania lub do otwartego panelu, zależnie od sesji. Po zalogowaniu domyślnym celem jest `/`. Ewentualny adres powrotu może prowadzić tylko do dozwolonej trasy tej aplikacji.
- [x] TanStack Router sprawdza sesję przed otwarciem chronionych widoków, także po odświeżeniu. Hono niezależnie sprawdza sesję dla każdej chronionej operacji. Brak sesji, zmienione cookie lub błąd pobrania statusu nie umożliwiają dostępu.
- [x] Ważna sesja działa po ponownym uruchomieniu procesu z tym samym katalogiem danych. Po 24 godzinach od wydania przestaje działać, również przy ponownym wysłaniu starego cookie bezpośrednio do API.
- [x] Przycisk „Log out” wywołuje `POST /api/logout`. Serwer unieważnia bieżącą sesję w SQLite i usuwa cookie. Ponowne użycie zachowanej kopii nie przywraca dostępu. Wylogowanie nie otwiera pierwszej konfiguracji.
- [x] Operacje zmieniające stan wymagają JSON i zgodnego `Origin`. Żądanie z obcej strony nie może zalogować ani wylogować administratora. Cookies zachowują zasady z 05, a panel nie zapisuje sekretów w lokalnym magazynie przeglądarki. Błędy i logi nie ujawniają danych uwierzytelniających.

## Comments

### 2026-12-23 — odbiór lokalny etapu 4

- Na izolowanych bazach SQLite sprawdzono w przeglądarce konfigurację, logowanie samym hasłem, odświeżenie i wylogowanie. Build Hono i Vite: powrót na / po zalogowaniu, bez obsługi adresu powrotnego. /setup (także stary link) i /setup/password prowadzą po konfiguracji do /login albo do /, zależnie od sesji. Formularz i panel bez poziomego przewijania przy 320, 390, 800 i 1536 px.
- Po zatrzymaniu API za Vite żadna z czterech tras nie otworzyła panelu ani formularza. „Check again” po przywróceniu API prowadzi do logowania. Błąd wylogowania nie pokazuje sukcesu; ponowienie działa.
- Bezpośrednie HTTP: błędne hasło → 401 bez Set-Cookie. Sześć równoczesnych błędnych prób → pięć 401 i jedno 429. Limit 5 nieudanych prób na 60 s na proces, bez IP. Poprawne hasło w czasie blokady → 429 z Retry-After, po upływie okna → 204. Aktywna sesja działa w czasie blokady.
- Nowy proces na tym samym DATA_DIR zachował sesję i pierwotny termin (24 h od wydania). Wygaśnięcie zasymulowano przez przesunięcie terminu w izolowanej bazie w przeszłość. Brak, zmiana, wygaśnięcie lub ponowne użycie unieważnionego cookie → brak dostępu, POST /api/logout zwraca 401. „Log out” usuwa tylko bieżącą sesję i cookie (Max-Age=0), druga sesja działa, obie operacje konfiguracji zwracają 403.
- Logowanie i wylogowanie: obcy lub brakujący Origin → 403, zły typ treści → 415, błędny JSON → 400. Przez lokalne proxy TLS potwierdzono HttpOnly, SameSite=Lax, Secure, Path=/, brak Domain i Max-Age=86400. Nie stwierdzono sekretów w localStorage, sessionStorage, sprawdzonych błędach ani logach.
- Po niezależnym przeglądzie kontrola sesji poprzedza limit treści wylogowania (za duże żądanie: 401 bez sesji, 413 z sesją), a limit logowania mierzy czas przez performance.now(). Powtórzono kontrolę limitu i unieważnienia sesji.
- Przeszły pnpm build:web, pnpm check (lint, typy, 47/47 istniejących testów) i git diff --check. Odbiór logowania był ręczny. Bez nowych testów, commitów i PR-ów.
