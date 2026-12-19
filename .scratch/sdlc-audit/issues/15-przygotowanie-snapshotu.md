# 15: Przygotowanie i odzyskiwanie snapshotu

Status: done

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Silnik pobiera syntetyczne archiwum przez kontrolowane HTTP i przygotowuje rzeczywiste pliki snapshotu do analizy.

**Blocked by:** [10 — Przerwanie i wznowienie procesu w scenariuszu](10-restart-procesu.md)

**[Historyjki ze specyfikacji](../spec.md)** — 28, 29

## Kryteria akceptacji

- [x] `snapshot:download` potwierdza pobranie dla zapisanego `head.sha`, pominięcie katalogu nadrzędnego archiwum oraz obecność zmienionych i niezmienionych plików. Patch nie jest nakładany ponownie.
- [x] `snapshot:interrupted-download` przerywa przygotowanie po częściowym rozpakowaniu. Wznowienie usuwa porzuconą zawartość i udostępnia tylko kompletne pliki z właściwego commita.
- [x] `snapshot:missing` wykazuje zatrzymanie przed żądaniem modelu, gdy podstawowy snapshot jest niedostępny i nie ma gotowego raportu do odczytu.

## Dowód wykonania

Porównać żądany SHA, listę plików i liczbę wywołań modelu. Plik pozostawiony kontrolnie po przerwaniu ma spowodować porażkę, jeśli przetrwa ponowną ekstrakcję.

## Comments

Scalono do `feature/automatic-review` w [PR #21](https://github.com/anrunt/ReviewLab/pull/21). Zweryfikowano ponownie po pełnej integracji Etapu 3 w [PR #23](https://github.com/anrunt/ReviewLab/pull/23) ([przebieg GitHub Actions](https://github.com/anrunt/ReviewLab/actions/runs/50495906174/job/155808512800)).

Rzeczywista ekstrakcja została zatrzymana po pierwszym pliku. Wznowienie usunęło porzucony marker i udostępniło oba kompletne pliki z tego samego SHA. Brak snapshotu bez gotowego raportu dał SNAPSHOT_FAILED przy 0 wywołaniach modelu.

Wybrana reprodukcja: `pnpm test snapshot:interrupted-download`.
