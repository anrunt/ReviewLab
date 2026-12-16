# 15: Przygotowanie i odzyskiwanie snapshotu

Status: ready-for-agent

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Silnik pobiera syntetyczne archiwum przez kontrolowane HTTP i przygotowuje rzeczywiste pliki snapshotu do analizy.

**Blocked by:** [08 — CLI do uruchamiania scenariuszy](08-cli-verify.md), [10 — Przerwanie i wznowienie procesu w scenariuszu](10-restart-procesu.md)

**[Historyjki ze specyfikacji](../spec.md)** — 28, 29

## Kryteria akceptacji

- [ ] `snapshot:download` potwierdza pobranie dla zapisanego `head.sha`, pominięcie katalogu nadrzędnego archiwum oraz obecność zmienionych i niezmienionych plików. Patch nie jest nakładany ponownie.
- [ ] `snapshot:interrupted-download` przerywa przygotowanie po częściowym rozpakowaniu. Wznowienie usuwa porzuconą zawartość i udostępnia tylko kompletne pliki z właściwego commita.
- [ ] `snapshot:missing` wykazuje zatrzymanie przed żądaniem modelu, gdy podstawowy snapshot jest niedostępny i nie ma gotowego raportu do odczytu.

## Dowód wykonania

Porównać żądany SHA, listę plików i liczbę wywołań modelu. Plik pozostawiony kontrolnie po przerwaniu ma spowodować porażkę, jeśli przetrwa ponowną ekstrakcję.
