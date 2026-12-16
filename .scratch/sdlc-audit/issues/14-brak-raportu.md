# 14: Brak raportu i automatyczne przypomnienie

Status: ready-for-agent

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Model kończący analizę bez wysłania raportu dostaje ograniczoną szansę uzupełnienia wyniku. Przebieg można sprawdzić przed restartem i po nim.

**Blocked by:** [08 — CLI do uruchamiania scenariuszy](08-cli-verify.md), [10 — Przerwanie i wznowienie procesu w scenariuszu](10-restart-procesu.md)

**[Historyjki ze specyfikacji](../spec.md)** — 26, 27

## Kryteria akceptacji

- [ ] `review:missing-report` kończy się błędem, gdy model mimo przypomnienia nie przekazał raportu. Brak zapisanego wyniku i kolejnych automatycznych prób.
- [ ] `review:report-reminder` wykazuje dokładnie jedno przypomnienie po pominięciu narzędzia, po czym poprawny raport zostaje zapisany bez zużycia korekty.
- [ ] `review:reminder-after-restart` zatrzymuje proces po utrwaleniu przypomnienia. Po wznowieniu model ponownie kończy bez raportu. Brak drugiego przypomnienia i fałszywego sukcesu.
- [ ] Sprawdzenie opiera się na przebiegu rozmowy. Nie wymusza obsługi historycznych wariantów tekstu przypomnienia.

## Dowód wykonania

Historia prób, liczba przypomnień i końcowy status. Kontrolnie dodatkowe przypomnienie po restarcie musi zostać wykryte.
