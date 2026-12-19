# 16: Weryfikacja narzędzi odczytu repozytorium

Status: done

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Kontrolowany model wywołuje rzeczywiste narzędzia odczytu na zbiorze plików o znanej zawartości.

**Blocked by:** [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 30, 31, 32

## Kryteria akceptacji

- [x] `snapshot:read-range` po wylistowaniu plików odczytuje dokładny zakres z poprawną numeracją oraz sprawdza brzeg pliku.
- [x] `snapshot:search` za pomocą prawdziwego `ripgrep` odnajduje oczekiwane ścieżki i linie oraz rozróżnia brak trafień od błędu.
- [x] `snapshot:path-validation` dopuszcza poprawny plik względny, a próby wyjścia poza snapshot ścieżką absolutną, segmentem nadrzędnym lub dowiązaniem nie zwracają treści zewnętrznej.
- [x] `snapshot:merge-base` pobiera jeden wskazany plik według utrwalonego SHA merge base. Bieżący stan gałęzi docelowej ma inną zawartość. Brak drugiego pełnego archiwum.

## Dowód wykonania

Oczekiwane i zwrócone linie oraz historia żądań. Sprawdzić, że kontrolna treść spoza snapshotu nie występuje w wyniku narzędzi.

## Comments

Scalono do `feature/automatic-review` w [PR #21](https://github.com/anrunt/ReviewLab/pull/21). Zweryfikowano ponownie po pełnej integracji Etapu 3 w [PR #23](https://github.com/anrunt/ReviewLab/pull/23) ([przebieg GitHub Actions](https://github.com/anrunt/ReviewLab/actions/runs/50495906174/job/155808512800)).

Potwierdzono dokładne linie i granicę pliku, trafienia, pusty wynik oraz obsługę błędu wykonania `ripgrep` (kod wyjścia 2 i zapytanie wieloliniowe), a także ochronę syntetycznych danych poza snapshotem. Odczyt historyczny użył utrwalonego merge base i jednego pełnego archiwum.

Wybrana reprodukcja: `pnpm test snapshot:`.
