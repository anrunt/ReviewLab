# 17: Równoległe review i blokady procesów

Status: ready-for-agent

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Dwa procesy korzystają z lokalnych baz SQLite i rzeczywistych blokad zgodnie z ADR-0001. Scenariusze odróżniają ochronę jednego review od globalnej blokady.

**Blocked by:** [08 — CLI do uruchamiania scenariuszy](08-cli-verify.md), [10 — Przerwanie i wznowienie procesu w scenariuszu](10-restart-procesu.md)

**[Historyjki ze specyfikacji](../spec.md)** — 33, 34

## Kryteria akceptacji

- [ ] `review:concurrent-resume` potwierdza przejęcie blokady przez pierwszy proces. Drugi proces dla tego samego UUID otrzymuje błąd bez drugiego żądania lub uszkodzenia rozmowy.
- [ ] `review:parallel-reviews` potwierdza nakładanie się pracy nad dwoma różnymi UUID. Każdy wynik odpowiada własnemu wejściu, bez mieszania snapshotów i baz.
- [ ] `review:lock-release` po awarii właściciela pozwala kolejnemu procesowi otworzyć to samo review bez ręcznego kasowania blokady.
- [ ] Procesy synchronizują się przez potwierdzone zdarzenia. Przekroczenie limitu oczekiwania jest widocznym niepowodzeniem.

## Dowód wykonania

Chronologia przejęcia i zwolnienia blokad dla PID-ów oraz UUID. Scenariusz równoległości musi wykryć kontrolny przebieg, w którym procesy pracują jeden po drugim.
