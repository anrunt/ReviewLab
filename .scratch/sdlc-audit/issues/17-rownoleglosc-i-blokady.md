# 17: Równoległe review i blokady procesów

Status: done

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Dwa procesy korzystają z lokalnych baz SQLite i rzeczywistych blokad zgodnie z ADR-0001. Scenariusze odróżniają ochronę jednego review od globalnej blokady.

**Blocked by:** [10 — Przerwanie i wznowienie procesu w scenariuszu](10-restart-procesu.md)

**[Historyjki ze specyfikacji](../spec.md)** — 33, 34

## Kryteria akceptacji

- [x] `review:concurrent-resume` potwierdza przejęcie blokady przez pierwszy proces. Drugi proces dla tego samego UUID otrzymuje błąd bez drugiego żądania lub uszkodzenia rozmowy.
- [x] `review:parallel-reviews` potwierdza nakładanie się pracy nad dwoma różnymi UUID. Każdy wynik odpowiada własnemu wejściu, bez mieszania snapshotów i baz.
- [x] `review:lock-release` po awarii właściciela pozwala kolejnemu procesowi otworzyć to samo review bez ręcznego kasowania blokady.
- [x] Procesy synchronizują się przez potwierdzone zdarzenia. Przekroczenie limitu oczekiwania jest widocznym niepowodzeniem.

## Dowód wykonania

Chronologia przejęcia i zwolnienia blokad dla PID-ów oraz UUID. Scenariusz równoległości musi wykryć kontrolny przebieg, w którym procesy pracują jeden po drugim.

## Comments

Scalono do `feature/automatic-review` w [PR #22](https://github.com/anrunt/ReviewLab/pull/22). Zweryfikowano ponownie po pełnej integracji Etapu 3 w [PR #23](https://github.com/anrunt/ReviewLab/pull/23) ([przebieg GitHub Actions](https://github.com/anrunt/ReviewLab/actions/runs/50495906174/job/155808512800)).

Realne procesy potwierdziły konflikt jednego UUID, nakładanie się pracy różnych UUID i możliwość otwarcia review po SIGKILL. Kontrolny przebieg szeregowy został rozpoznany jako brak nakładania się pracy.

Wybrana reprodukcja: `pnpm test review:parallel-reviews`.
