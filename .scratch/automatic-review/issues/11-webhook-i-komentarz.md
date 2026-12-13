# 11: Przyjęcie webhooka i pierwszy komentarz bota

Status: ready-for-agent

**What to build:** Po otwarciu nowego, gotowego PR-a w wybranym repozytorium autor widzi jedno potwierdzenie oczekiwania na review. Serwer zachowuje zlecenie w SQLite zgodnie z ADR-0005.

**Blocked by:** [10 — Instalacja GitHub App i wybór repozytoriów](10-instalacja-github-app.md)

**Historyjki ze specyfikacji** — 14, 15, 16, 17, 20, 21, 22, 26, 43

## Kryteria akceptacji

- [ ] Serwer weryfikuje podpis, instalację i dostęp. Błędne lub obce dostawy, PR-y sprzed włączenia, forki, wyłączone repozytoria i domyślnie PR-y autorstwa botów nie powodują komentarza ani analizy.
- [ ] Tylko `opened` może utworzyć zlecenie. Serwer sprawdza aktualny stan PR-a. Draft otrzymuje `waiting_for_ready` bez komentarza, a gotowy PR trafia do `queued`.
- [ ] Przed potwierdzeniem przyjęcia webhooka serwer trwale zapisuje zlecenie lub rozpoznaje powtórzenie. Identyfikator dostawy oraz para repozytorium i numer PR-a chronią przed duplikatami również po restarcie.
- [ ] Zlecenie zachowuje instalację, repozytorium, numer PR-a, SHA ze zdarzenia, czasy przyjęcia i gotowości oraz stan publikacji. Nie zawiera danych logowania.
- [ ] Po zapisie, poza obsługą webhooka, bot publikuje komentarz ze znacznikiem zlecenia ukrytym w Markdown. Serwer zapisuje identyfikator potwierdzonego komentarza. Brak potwierdzenia nie zezwala na pobranie snapshotu ani użycie modelu.
