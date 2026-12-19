# 14: Brak raportu i automatyczne przypomnienie

Status: done

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Model kończący analizę bez wysłania raportu dostaje ograniczoną szansę uzupełnienia wyniku. Przebieg można sprawdzić przed restartem i po nim.

**Blocked by:** [10 — Przerwanie i wznowienie procesu w scenariuszu](10-restart-procesu.md)

**[Historyjki ze specyfikacji](../spec.md)** — 26, 27

## Kryteria akceptacji

- [x] `review:missing-report` kończy się błędem, gdy model mimo przypomnienia nie przekazał raportu. Brak zapisanego wyniku i kolejnych automatycznych prób.
- [x] `review:report-reminder` wykazuje dokładnie jedno przypomnienie po pominięciu narzędzia, po czym poprawny raport zostaje zapisany bez zużycia korekty.
- [x] `review:reminder-after-restart` zatrzymuje proces po utrwaleniu przypomnienia. Po wznowieniu model ponownie kończy bez raportu. Brak drugiego przypomnienia i fałszywego sukcesu.
- [x] Sprawdzenie opiera się na przebiegu rozmowy. Nie wymusza obsługi historycznych wariantów tekstu przypomnienia.

## Dowód wykonania

Historia prób, liczba przypomnień i końcowy status. Kontrolnie dodatkowe przypomnienie po restarcie musi zostać wykryte.

## Comments

Scalono do `feature/automatic-review` w [PR #18](https://github.com/anrunt/ReviewLab/pull/18). Zweryfikowano ponownie po pełnej integracji Etapu 3 w [PR #23](https://github.com/anrunt/ReviewLab/pull/23) ([przebieg GitHub Actions](https://github.com/anrunt/ReviewLab/actions/runs/50495906174/job/155808512800)).

Przypomnienie występuje dokładnie raz i nie zużywa korekty. Po zatrzymaniu i wznowieniu utrwalony identyfikator przypomnienia nie zmienia się; brak raportu kończy się błędem bez drugiego przypomnienia.

Wybrana reprodukcja: `pnpm test review:reminder-after-restart`.
