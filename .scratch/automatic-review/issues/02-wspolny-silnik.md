# 02: Wydzielenie wspólnego silnika review

Status: done

**What to build:** CLI korzysta ze wspólnego pakietu, którego przyszły serwer będzie mógł użyć do rozpoczęcia i wznowienia review bez uruchamiania terminala. Obowiązują ADR-0001, ADR-0002 i ADR-0004.

**Blocked by:** [01 — Migracja CLI do pnpm workspaces](01-pnpm-workspaces.md)

**Historyjki ze specyfikacji** — 28, 34, 35, 37, 50

## Kryteria akceptacji

- [x] Rozpoczęcie review zwraca identyfikator i udostępnia wynik jako zwalidowany raport. Wznowienie korzysta z istniejącego identyfikatora, zapisanych SHA, kontekstu PR-a i promptu.
- [x] Pakiet przyjmuje dostęp do GitHuba od aplikacji wywołującej. Obsługa argumentów, wypisywanie wyniku i kończenie procesu pozostają w CLI.
- [x] Analiza korzysta z dotychczasowych narzędzi odczytu snapshotu i plików odniesienia. Niedostępny snapshot zatrzymuje pracę przed wywołaniem modelu.
- [x] Walidacja zachowuje limit 30 zmienionych linii małego diffu, sprawdzenie możliwości zastosowania i jedną trwałą próbę korekty raportu. Wznowienie nie zeruje tej próby.
- [x] Wywołujący rozróżnia raport, pracę przerwaną i końcowy błąd. CLI nadal prezentuje wynik lokalnie bez publikacji na GitHubie.

## Comments

Zamknięte po weryfikacji na [PR #1](https://github.com/anrunt/ReviewLab/pull/1). Sprawdzono wznowienie po awarii procesu oraz po anulowaniu przez `AbortController`. W obu przypadkach zachowano wejście review i rozmowę. Po `aborted` wznowienie utworzyło nowe żądanie w tej samej rozmowie. Ponowny odczyt zwrócił identyczny raport po usunięciu snapshotu. Nie publikowano komentarzy.

W osobnej rozmowie z modelem celowo wywołano błąd walidacji, anulowano korektę i wznowiono ją z zachowanym odrzuceniem. Na kopiach bazy sprawdzono blokadę po wyczerpaniu limitu, brak snapshotu i brak automatycznego ponowienia po `model_error`. Lokalna weryfikacja obejmowała też granicę 30 i 31 zmienionych linii oraz możliwość zastosowania diffu.

Lint i sprawdzenie typów z `--skipLibCheck` przeszły. Pełny typecheck nadal zgłasza 43 wcześniejsze błędy deklaracji zależności. Odczyt raportu zapisanego przed zakończeniem rozmowy pozostaje w zakresie [ticketu 03](03-odzyskanie-raportu.md).
