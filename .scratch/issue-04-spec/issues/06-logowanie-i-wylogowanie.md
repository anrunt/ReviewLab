# 06: Logowanie, wylogowanie i ochrona panelu

Status: ready-for-agent

**Etap 4** — Codzienny dostęp administratora

**What to build:** Administrator wraca do skonfigurowanej instancji, loguje się samym hasłem i może zakończyć bieżącą sesję. Panel i serwer chronią dane i operacje również przy wejściu przez bezpośredni adres lub po restarcie.

**Blocked by:** [05 — Ustawienie hasła i utworzenie administratora](05-utworzenie-administratora.md)

**Historyjki ze [specyfikacji](../spec.md)** — 20–28

## Kryteria akceptacji

- [ ] Formularz na `/login` wymaga wyłącznie hasła. `POST /api/login` sprawdza zapisane hasło i wydaje nową sesję administratora na 24 godziny. Błędne hasło nie daje sesji, a seria prób podlega ograniczeniu.
- [ ] Na skonfigurowanej instancji obie strony konfiguracji prowadzą do logowania lub do otwartego panelu, zależnie od sesji. Po zalogowaniu domyślnym celem jest `/`. Ewentualny adres powrotu może prowadzić tylko do dozwolonej trasy tej aplikacji.
- [ ] TanStack Router sprawdza sesję przed otwarciem chronionych widoków, także po odświeżeniu. Hono niezależnie sprawdza sesję dla każdej chronionej operacji. Brak sesji, zmienione cookie lub błąd pobrania statusu nie umożliwiają dostępu.
- [ ] Ważna sesja działa po ponownym uruchomieniu procesu z tym samym katalogiem danych. Po 24 godzinach od wydania przestaje działać, również przy ponownym wysłaniu starego cookie bezpośrednio do API.
- [ ] Przycisk „Log out” wywołuje `POST /api/logout`. Serwer unieważnia bieżącą sesję w SQLite i usuwa cookie. Ponowne użycie zachowanej kopii nie przywraca dostępu. Wylogowanie nie otwiera pierwszej konfiguracji.
- [ ] Operacje zmieniające stan wymagają JSON i zgodnego `Origin`. Żądanie z obcej strony nie może zalogować ani wylogować administratora. Cookies zachowują zasady z 05, a panel nie zapisuje sekretów w lokalnym magazynie przeglądarki. Błędy i logi nie ujawniają danych uwierzytelniających.
