# 10: Przerwanie i wznowienie procesu w scenariuszu

Status: done

**Etap 2** — Scenariusze w node:test i skill $verify

**What to build:** Scenariusz może zatrzymać proces Node w potwierdzonym punkcie przebiegu i wznowić to samo review w innym procesie. Pierwszą demonstracją jest przebieg rozwijany w tickecie 11.

**Blocked by:** [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 17

## Kryteria akceptacji

- [x] Proces sterujący czeka na obserwowalne zdarzenie, np. potwierdzenie trwałego zapisu. Brak zdarzenia w wyznaczonym czasie kończy przebieg błędem. Stałe opóźnienie nie stanowi dowodu osiągnięcia punktu.
- [x] Proces kończy się bez zwykłego zamknięcia silnika. Następny proces dostaje ten sam identyfikator review, katalog danych i bazę SQLite. Nie dziedziczy stanu w pamięci.
- [x] Da się rozróżnić awarię, kontrolowane anulowanie i zwykłe zakończenie. Wcześniejsze wyjście procesu nie jest uznawane za udaną symulację awarii.
- [x] Po powodzeniu i błędzie procesy potomne oraz katalogi scenariusza są sprzątane z zachowaniem dowodu przebiegu.

## Dowód wykonania

Chronologia demonstracji zawiera dwa różne PID-y, wspólny identyfikator review, potwierdzony punkt przerwania, sposób zakończenia i wynik odczytu w drugim procesie.

## Comments

[Demonstracja review:crash-after-report](../../../packages/reviewer/test/review-restart.test.ts) uruchamia ten sam plik w dwóch procesach Node. GitHub i model używają syntetycznych odpowiedzi. Silnik, pi-durable i SQLite działają bez zmian.

### Uruchomienie z katalogu głównego

```sh
pnpm test review:crash-after-report
pnpm test review:
pnpm check
```

Po włączeniu [polecenia z zadania 08](08-skill-verify.md) na Node 25.8.0 dokładna nazwa uruchomiła jeden scenariusz. Dla review `0347c5b9-ef47-426d-a4b4-3b0e55a7d821` proces 27980 potwierdził zapis raportu i zakończył się przez `SIGKILL`. Proces 28053 odzyskał ten sam raport bez ostrzeżeń i zakończył się kodem 0. Sterownik usunął katalog scenariusza.

Prefiks `review:` uruchomił po jednym `review:crash-after-report` i `review:success`. Literówka w `pnpm test review:crash-after-reprot` dała kod 1 i komunikat o braku dopasowania.

### Pierwotna próba przerwania i wznowienia

Oba procesy korzystały z UUID `c81c63c7-253a-4895-8bc4-696c1e14b100` i katalogu domowego `/tmp/review-restart-VTw2DR`.

1. PID 30707 uruchomił `runReview`. W `ToolTask.afterTool` po `submit_review_report` odczyt z `ReviewDoc` potwierdził zgodność raportu ze wzorcem i `reportToolResultId === null`. Proces wysłał potwierdzenie i czekał przed zakończeniem rozmowy.
2. Sterownik sprawdził wiadomość, wysłał `SIGKILL` i potwierdził `code=null signal=SIGKILL`. Powrót z `runReview`, także ze statusem `interrupted`, oznaczałby błąd demonstracji.
3. PID 30738 znalazł istniejącą bazę `.local/share/reviewLab/reviews/<uuid>/conversation.sqlite` i snapshot. `resumeReview` zwróciło `completed`, ten sam UUID i identyczny raport bez ostrzeżeń. Snapshot zniknął. Proces zakończył się z `code=0 signal=null`.
4. Po teście sprawdzono, że oba PID-y zniknęły z `/proc`, a wspólny katalog został usunięty.

W dwóch jednorazowych próbach przed potwierdzeniem zapisu sterownik poprawnie odrzucił przebieg. W obu przypadkach `node:test` zwrócił kod 1, nie wystartował drugi proces, a po zakończeniu potwierdzono brak procesu i jego katalogu.

- `SIGTERM` wysłany do PID 30451 dał `start exited before confirmation code=null signal=SIGTERM`.
- `SIGSTOP` wysłany do PID 30502 uniemożliwił potwierdzenie. Po 30 s sterownik zakończył proces i zgłosił `start timed out code=null signal=SIGKILL`.

`pnpm check` zaliczyło lint, kontrolę typów i 13/13 testów, w tym po jednym wykonaniu `review:success` oraz `review:crash-after-report`. Dalsze scenariusze i liczniki wznowienia pozostają w zadaniu 11.
