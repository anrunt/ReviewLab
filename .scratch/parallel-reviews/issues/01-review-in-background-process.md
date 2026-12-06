# 01: Uruchom pojedyncze review w procesie w tle

Status: ready-for-agent

**Blocked by:** None (can start immediately).

`review <PR_URL>` uruchamia na żądanie lokalny proces, który jest właścicielem bazy rozmów i Harnessu. Terminal zleca wykonanie review i odbiera jego ID oraz raport. Na początku wydziel cykl życia Harnessu z wykonania pojedynczego review, a następnie przeprowadź to polecenie przez lokalne połączenie z procesem w tle.

## Kryteria akceptacji

- [ ] Gdy proces w tle jeszcze nie działa, `review <PR_URL>` uruchamia go, nawiązuje lokalne połączenie i otrzymuje ID oraz raport tej samej oceny. Format raportu w CLI pozostaje zgodny z obecnym.
- [ ] Proces zdobywa wyłączną blokadę przed otwarciem wspólnej bazy. Po zakończeniu pojedynczego zlecenia zamyka Harness i bazę, zwalnia blokadę oraz kończy pracę. Następne wywołanie może uruchomić nowy proces.
- [ ] Błąd startu albo błąd podczas wykonywania review kończy oczekiwanie CLI czytelnym komunikatem i kodem błędu. Zasoby uzyskane podczas nieudanego startu są sprzątane z zachowaniem wyłączności bazy.
- [ ] `Ctrl+C` podczas aktywnej analizy pojedynczego review nadal zatrzymuje tę analizę. Dotychczasowe `resume <review-id>` nadal działa, gdy baza jest wolna.
- [ ] Połączenie lokalne respektuje prywatność danych aplikacji, a komunikaty CLI zachowują zasady ochrony danych uwierzytelniających.

[Specyfikacja](../spec.md)
