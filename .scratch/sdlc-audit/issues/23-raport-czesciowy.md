# 23: Zachowanie ograniczeń raportu częściowego

Status: ready-for-agent

**Etap 4** — Stan i zakończenie review

**What to build:** Odbiorca otrzymuje te same informacje o brakach danych podczas pierwszego odczytu i po odzyskaniu wyniku. Najpierw potwierdzić istniejące zachowanie, a kod zmieniać tylko w razie wykazanej rozbieżności.

**Blocked by:** [11 — Odzyskiwanie review po awarii](11-odzyskiwanie-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 45, 46

## Kryteria akceptacji

- [ ] Dla patchy brakujących, pustych i zawierających same białe znaki wynik zawiera `MISSING_PATCHES` z właściwymi nazwami i liczebnością. Dla pełnego wejścia ostrzeżenia nie ma.
- [ ] Ostrzeżenie wynika z utrwalonego wejścia przy zwracaniu wyniku, także po usunięciu snapshotu, zmianie PR-a i wznowieniu bez modelu.
- [ ] Pusty tekst `limitations` i pusta lista problemów pozostają dozwolone. Brak patcha nie dowodzi braku odczytu pliku. Treść ograniczeń podana przez model pozostaje zachowana.
- [ ] Nie wprowadzono obowiązkowej deklaracji pokrycia plików ani dodatkowego żądania do modelu.

## Dowód wykonania

Zestawić raport i ostrzeżenia przed zamknięciem oraz po wznowieniu dla pełnego i częściowego wejścia. Wykazać brak dodatkowych wywołań modelu i GitHuba.
