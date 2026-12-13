# 02: Wydzielenie wspólnego silnika review

Status: ready-for-agent

**What to build:** CLI korzysta ze wspólnego pakietu, którego przyszły serwer będzie mógł użyć do rozpoczęcia i wznowienia review bez uruchamiania terminala. Obowiązują ADR-0001, ADR-0002 i ADR-0004.

**Blocked by:** [01 — Migracja CLI do pnpm workspaces](01-pnpm-workspaces.md)

**Historyjki ze specyfikacji** — 28, 34, 35, 37, 50

## Kryteria akceptacji

- [ ] Rozpoczęcie review zwraca identyfikator i udostępnia wynik jako zwalidowany raport. Wznowienie korzysta z istniejącego identyfikatora, zapisanych SHA, kontekstu PR-a i promptu.
- [ ] Pakiet przyjmuje dostęp do GitHuba od aplikacji wywołującej. Obsługa argumentów, wypisywanie wyniku i kończenie procesu pozostają w CLI.
- [ ] Analiza korzysta z dotychczasowych narzędzi odczytu snapshotu i plików odniesienia. Niedostępny snapshot zatrzymuje pracę przed wywołaniem modelu.
- [ ] Walidacja zachowuje limit 30 zmienionych linii małego diffu, sprawdzenie możliwości zastosowania i jedną trwałą próbę korekty raportu. Wznowienie nie zeruje tej próby.
- [ ] Wywołujący rozróżnia raport, pracę przerwaną i końcowy błąd. CLI nadal prezentuje wynik lokalnie bez publikacji na GitHubie.
