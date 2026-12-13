# 08: Logowanie OpenAI na VPS-ie jedną komendą

Status: ready-for-agent

**What to build:** Administrator uruchamia lokalne narzędzie przez `npx` na komputerze z przeglądarką. Narzędzie prowadzi go przez autoryzację instancji działającej w Dockerze na VPS-ie.

**Blocked by:** [05 — Uruchomienie serwera przez Docker Compose](05-docker-compose.md), [07 — Połączenie konta OpenAI z panelu](07-openai-oauth.md)

**Historyjki ze specyfikacji** — 8, 9, 10

## Kryteria akceptacji

- [ ] Udokumentowana komenda sprawdza lokalny port, korzysta z systemowego klienta SSH i otwiera tymczasowy tunel do poprawnej instancji. Administrator potwierdza logowanie w przeglądarce.
- [ ] Adres powrotny OAuth dociera do aplikacji w kontenerze. Port powrotny na hoście Dockera jest dostępny wyłącznie lokalnie. Nie trzeba kopiować adresów przekierowania ani plików z tokenami.
- [ ] Panel potwierdza połączenie. Po zamknięciu tunelu i odłączeniu komputera administratora serwer nadal ma dostęp do konta.
- [ ] Sukces, anulowanie, błąd i przekroczenie czasu zwalniają zasoby narzędzia. Zajęty port lub nieudane SSH dają czytelny komunikat i nie zamykają obcego procesu.
- [ ] Instrukcja rozróżnia kroki na VPS-ie i na komputerze administratora. Nazwa pakietu i przebieg są zweryfikowane dla przeglądarki na osobnej maszynie.
