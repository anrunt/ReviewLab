# 11: Odzyskiwanie review po awarii

Status: ready-for-agent

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Pięć scenariuszy odtwarza przypadki wznowienia znane ze wspólnego silnika. Obserwacja rozróżnia kontynuowanie analizy od odczytu gotowego wyniku.

**Blocked by:** [08 — CLI do uruchamiania scenariuszy](08-cli-verify.md), [10 — Przerwanie i wznowienie procesu w scenariuszu](10-restart-procesu.md)

**[Historyjki ze specyfikacji](../spec.md)** — 18, 19, 20

## Kryteria akceptacji

- [ ] `review:resume` przerywa pracę bez raportu. Drugi proces kontynuuje to samo review, osiąga poprawny wynik i nie tworzy drugiej rozmowy. Niezapisane żądanie może zostać ponowione.
- [ ] `review:crash-after-report` zatrzymuje proces po trwałym zapisie raportu i przed zakończeniem rozmowy. Drugi proces odczytuje identyczny raport z SQLite bez dodatkowego pobrania, żądania modelu ani zużycia korekty.
- [ ] `review:cleanup-failure` otrzymuje raport z `SNAPSHOT_CLEANUP_FAILED`. Po przywróceniu dostępu kolejne wznowienie usuwa snapshot i zachowuje raport, wejście oraz rozmowę.
- [ ] `review:resume-without-model-access` odzyskuje zapisany raport przy niedostępnym modelu, bez inicjowania analizy.
- [ ] `review:resume-preserves-input` zmienia bieżącą odpowiedź GitHuba i prompt między procesami. UUID, kontekst PR-a, zapisane SHA, merge base oraz treść użytego promptu pozostają pierwotne.

## Dowód wykonania

Oś czasu obu procesów, porównanie raportów i przyrosty liczników. Kontrolnie dodatkowe żądanie modelu po zapisie ma spowodować porażkę.
