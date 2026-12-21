# 05: Ustawienie hasła i utworzenie administratora

Status: ready-for-agent

**Etap 3** — Jednorazowy link i ustawienie hasła

**What to build:** Po potwierdzeniu kodu właściciel ustawia hasło i trafia bezpośrednio do chronionego panelu. Od tej chwili pierwsza konfiguracja pozostaje trwale zamknięta. Cały przebieg można wykonać z ręcznie wpisanym kodem.

**Blocked by:** [03 — Jednorazowy kod konfiguracyjny i potwierdzenie dostępu do serwera](03-kod-konfiguracyjny.md)

**Historyjki ze [specyfikacji](../spec.md)** — 12, 15–20, 23–25, 27

## Kryteria akceptacji

- [ ] Po ręcznym potwierdzeniu kodu właściciel przechodzi na `/setup/password`. Formularz pokazuje wymóg co najmniej 15 znaków i prosi o potwierdzenie hasła.
- [ ] `POST /api/setup/password` sprawdza ważność sesji konfiguracji, zgodność pól `password` i `confirmPassword`, długość hasła, JSON oraz pochodzenie żądania. Poprawienie pomyłki w ciągu ważności sesji nie wymaga kolejnego kodu.
- [ ] Druga przeglądarka, osoba znająca jedynie adres oraz posiadacz wygasłej sesji nie mogą zapisać hasła ani uzyskać dostępu do panelu. Obowiązuje to również po pominięciu formularza.
- [ ] Serwer używa Argon2id z losową solą i ponownie sprawdza uprawnienie przed zapisem. SQLite dopuszcza najwyżej jednego administratora. Zapis administratora i pierwszej sesji odbywa się w jednej transakcji. Z dwóch równoczesnych prób tylko jedna zapisuje hasło i otrzymuje sesję.
- [ ] Po sukcesie serwer unieważnia sesję konfiguracji i wydaje nową sesję administratora. Panel otwiera `/` bez ponownego logowania. Status potwierdza konfigurację instancji, a zalogowanie dotyczy tylko właściwej przeglądarki.
- [ ] Sesja administratora ma losowy identyfikator w cookie ograniczonym do hosta z `HttpOnly`, `SameSite=Lax` i `Secure` przy HTTPS. SQLite zachowuje jedynie skrót SHA-256 identyfikatora oraz termin wygaśnięcia po 24 godzinach. Restart nie wydłuża ważności sesji.
- [ ] Po zapisie, również po przerwaniu procesu tuż po zatwierdzeniu transakcji, serwer nie wydaje kolejnego kodu, usuwa pozostałości prywatnego pliku i odrzuca obie operacje konfiguracji. Powrót zalogowanego administratora na stronę konfiguracji prowadzi do panelu.
