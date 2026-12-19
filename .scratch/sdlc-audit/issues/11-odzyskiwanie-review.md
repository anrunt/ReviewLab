# 11: Odzyskiwanie review po awarii

Status: done

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Pięć scenariuszy odtwarza przypadki wznowienia znane ze wspólnego silnika. Obserwacja rozróżnia kontynuowanie analizy od odczytu gotowego wyniku.

**Blocked by:** [10 — Przerwanie i wznowienie procesu w scenariuszu](10-restart-procesu.md)

**[Historyjki ze specyfikacji](../spec.md)** — 18, 19, 20

## Kryteria akceptacji

- [x] `review:resume` przerywa pracę bez raportu. Drugi proces kontynuuje to samo review, osiąga poprawny wynik i nie tworzy drugiej rozmowy. Niezapisane żądanie może zostać ponowione.
- [x] `review:crash-after-report` zatrzymuje proces po trwałym zapisie raportu i przed zakończeniem rozmowy. Drugi proces odczytuje identyczny raport z SQLite bez dodatkowego pobrania, żądania modelu ani zużycia korekty.
- [x] `review:cleanup-failure` otrzymuje raport z `SNAPSHOT_CLEANUP_FAILED`. Po przywróceniu dostępu kolejne wznowienie usuwa snapshot i zachowuje raport, wejście oraz rozmowę.
- [x] `review:resume-without-model-access` odzyskuje zapisany raport przy niedostępnym modelu, bez inicjowania analizy.
- [x] `review:resume-preserves-input` zmienia bieżącą odpowiedź GitHuba i prompt między procesami. UUID, kontekst PR-a, zapisane SHA, merge base oraz treść użytego promptu pozostają pierwotne.

## Dowód wykonania

Oś czasu obu procesów, porównanie raportów i przyrosty liczników. Kontrolnie dodatkowe żądanie modelu po zapisie ma spowodować porażkę.

## Comments

Scalono do `feature/automatic-review` w [PR #20](https://github.com/anrunt/ReviewLab/pull/20). Zweryfikowano ponownie po pełnej integracji Etapu 3 w [PR #23](https://github.com/anrunt/ReviewLab/pull/23) ([przebieg GitHub Actions](https://github.com/anrunt/ReviewLab/actions/runs/50495906174/job/155808512800)).

Dwa procesy użyły tego samego UUID i SQLite. Po trwałym zapisie: identyczny raport, +0 wywołań modelu, +0 pobrań i +0 korekt. Wariant bez raportu kontynuował analizę, a warianty sprzątania i niedostępnego modelu zachowały raport. Asercje sprawdziły też pierwotne SHA, merge base, aktywne instrukcje i rozmowę.

Wybrana reprodukcja: `pnpm test review:crash-after-report`.
