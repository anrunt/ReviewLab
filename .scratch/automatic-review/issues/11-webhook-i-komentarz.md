# 11: Przyjęcie webhooka i pierwszy komentarz bota

Status: done

**What to build:** Po otwarciu nowego, gotowego PR-a w wybranym repozytorium autor widzi jedno potwierdzenie oczekiwania na review. Serwer zachowuje zlecenie w SQLite zgodnie z ADR-0005.

**Blocked by:** [10 — Instalacja GitHub App i wybór repozytoriów](10-instalacja-github-app.md)

**Historyjki ze specyfikacji** — 14, 15, 16, 17, 20, 21, 22, 26, 43

## Kryteria akceptacji

- [x] Serwer weryfikuje podpis, instalację i dostęp. Błędne lub obce dostawy, PR-y sprzed włączenia, forki, wyłączone repozytoria i domyślnie PR-y autorstwa botów nie powodują komentarza ani analizy.
- [x] Tylko `opened` może utworzyć zlecenie. Serwer sprawdza aktualny stan PR-a. Draft otrzymuje `waiting_for_ready` bez komentarza, a gotowy PR trafia do `queued`.
- [x] Przed potwierdzeniem przyjęcia webhooka serwer trwale zapisuje zlecenie lub rozpoznaje powtórzenie. Identyfikator dostawy oraz para repozytorium i numer PR-a chronią przed duplikatami również po restarcie.
- [x] Zlecenie zachowuje instalację, repozytorium, numer PR-a, SHA ze zdarzenia, czasy przyjęcia i gotowości oraz stan publikacji. Nie zawiera danych logowania.
- [x] Po zapisie, poza obsługą webhooka, bot publikuje komentarz ze znacznikiem zlecenia ukrytym w Markdown. Serwer zapisuje identyfikator potwierdzonego komentarza. Brak potwierdzenia nie zezwala na pobranie snapshotu ani użycie modelu.

## Comments

W [testowym PR-ze #37](https://github.com/anrunt/ReviewLab/pull/37) bot opublikował [jeden komentarz](https://github.com/anrunt/ReviewLab/pull/37#issuecomment-8261444743). Ukryty znacznik odpowiadał identyfikatorowi zlecenia w SQLite. Serwer zapisał `status = queued`, `publication_status = published` i `comment_id = 8261444743`. PR zamknięto bez scalania.

`pnpm test github-installation:` (5/5) i `pnpm check` (lint, typy, 79/79 testów) przeszły. Ręcznie, z lokalnym API symulującym GitHuba i tymczasową bazą SQLite, sprawdzono też powtórne dostawy, draft, zamknięty PR, utratę odpowiedzi, timeout, błędny identyfikator komentarza, limity żądań i błędy HTTP. Automatyczne wykonanie review i odzyskiwanie publikacji pozostają w kolejnych zadaniach.
