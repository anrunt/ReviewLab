# 05: Ustawienie hasła i utworzenie administratora

Status: done

**Etap 3** — Jednorazowy link i ustawienie hasła

**What to build:** Po potwierdzeniu kodu właściciel ustawia hasło i trafia bezpośrednio do chronionego panelu. Od tej chwili pierwsza konfiguracja pozostaje trwale zamknięta. Cały przebieg można wykonać z ręcznie wpisanym kodem.

**Blocked by:** [03 — Jednorazowy kod konfiguracyjny i potwierdzenie dostępu do serwera](03-kod-konfiguracyjny.md)

**Historyjki ze [specyfikacji](../spec.md)** — 12, 15–20, 23–25, 27

## Kryteria akceptacji

- [x] Po ręcznym potwierdzeniu kodu właściciel przechodzi na `/setup/password`. Formularz pokazuje wymóg co najmniej 15 znaków i prosi o potwierdzenie hasła.
- [x] `POST /api/setup/password` sprawdza ważność sesji konfiguracji, zgodność pól `password` i `confirmPassword`, długość hasła, JSON oraz pochodzenie żądania. Poprawienie pomyłki w ciągu ważności sesji nie wymaga kolejnego kodu.
- [x] Druga przeglądarka, osoba znająca jedynie adres oraz posiadacz wygasłej sesji nie mogą zapisać hasła ani uzyskać dostępu do panelu. Obowiązuje to również po pominięciu formularza.
- [x] Serwer używa Argon2id z losową solą i ponownie sprawdza uprawnienie przed zapisem. SQLite dopuszcza najwyżej jednego administratora. Zapis administratora i pierwszej sesji odbywa się w jednej transakcji. Z dwóch równoczesnych prób tylko jedna zapisuje hasło i otrzymuje sesję.
- [x] Po sukcesie serwer unieważnia sesję konfiguracji i wydaje nową sesję administratora. Panel otwiera `/` bez ponownego logowania. Status potwierdza konfigurację instancji, a zalogowanie dotyczy tylko właściwej przeglądarki.
- [x] Sesja administratora ma losowy identyfikator w cookie ograniczonym do hosta z `HttpOnly`, `SameSite=Lax` i `Secure` przy HTTPS. SQLite zachowuje jedynie skrót SHA-256 identyfikatora oraz termin wygaśnięcia po 24 godzinach. Restart nie wydłuża ważności sesji.
- [x] Po zapisie, również po przerwaniu procesu tuż po zatwierdzeniu transakcji, serwer nie wydaje kolejnego kodu, usuwa pozostałości prywatnego pliku i odrzuca obie operacje konfiguracji. Powrót zalogowanego administratora na stronę konfiguracji prowadzi do panelu.

## Comments

### 2026-12-23 — odbiór lokalny etapu 3

- Dwa niezależne profile przeglądarki, produkcyjny build Hono oraz Vite: po linku i po ręcznym kodzie działa /setup/password. Sprawdzono krótkie hasło, różne potwierdzenie i poprawkę bez ponownego kodu. Poprawny zapis (204) otworzył / z zalogowanym administratorem. Drugi profil nie uzyskał dostępu; ponowne otwarcie linku przez administratora prowadzi do panelu. Sprawdzono szerokości 320, 390, 800 i 1536 px.
- Bezpośrednie API: brak sesji, zmienione cookie i obcy lub brakujący Origin → 403; inny typ treści → 415; krótkie i różne hasła → 400. W osobnej kopii z sesją konfiguracji skróconą do 2 s ponowne użycie wygasłego tokenu → 403. W projekcie pozostało 10 minut.
- Dwie równoczesne próby z różnymi hasłami w jednej sesji → 204 i 403, w SQLite jeden administrator i jedna sesja. Systemowa libargon2 przyjęła wyłącznie zwycięskie hasło. To samo hasło na dwóch instancjach dało różne sole i skróty. Wymuszony błąd wstawienia sesji wycofał obydwa zapisy; po usunięciu przyczyny można było kontynuować konfigurację.
- Sprawdzono usunięcie cookie konfiguracji, nowe cookie bez Domain, HttpOnly, SameSite=Lax, Max-Age=86400 oraz Secure przez proxy HTTPS. SQLite zawiera wyłącznie zgodny skrót SHA-256 tokenu i termin sesji. Restart zachował dostęp i ten sam termin. Po przesunięciu terminu w izolowanej bazie w przeszłość wcześniejsze cookie nie dawało dostępu.
- W osobnej kopii wymuszono SIGKILL bezpośrednio po COMMIT przed odpowiedzią HTTP. Nowy proces na tej samej bazie nie wydał kodu, usunął pozostawiony plik, zwrócił configured=true i 403 dla obu operacji konfiguracji. Migracja v1→v2 działa z pustą bazą i z istniejącym administratorem bez zmiany jego danych. Uszkodzona baza, nieobsługiwana wersja i v2 bez tabeli sesji zatrzymały start bez wydania kodu.
- Po integracji i przeglądzie przeszły `pnpm build:web` i `pnpm check` (lint, typy, 47 istniejących testów). Zachowanie konfiguracji sprawdzono ręcznie. Bez nowych testów, commitów i PR-ów.
