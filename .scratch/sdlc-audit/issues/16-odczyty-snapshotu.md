# 16: Weryfikacja narzędzi odczytu repozytorium

Status: ready-for-agent

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Kontrolowany model wywołuje rzeczywiste narzędzia odczytu na zbiorze plików o znanej zawartości.

**Blocked by:** [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 30, 31, 32

## Kryteria akceptacji

- [ ] `snapshot:read-range` po wylistowaniu plików odczytuje dokładny zakres z poprawną numeracją oraz sprawdza brzeg pliku.
- [ ] `snapshot:search` za pomocą prawdziwego `ripgrep` odnajduje oczekiwane ścieżki i linie oraz rozróżnia brak trafień od błędu.
- [ ] `snapshot:path-validation` dopuszcza poprawny plik względny, a próby wyjścia poza snapshot ścieżką absolutną, segmentem nadrzędnym lub dowiązaniem nie zwracają treści zewnętrznej.
- [ ] `snapshot:merge-base` pobiera jeden wskazany plik według utrwalonego SHA merge base. Bieżący stan gałęzi docelowej ma inną zawartość. Brak drugiego pełnego archiwum.

## Dowód wykonania

Oczekiwane i zwrócone linie oraz historia żądań. Sprawdzić, że kontrolna treść spoza snapshotu nie występuje w wyniku narzędzi.
