# 12: Jawne ponawianie analizy

Status: ready-for-agent

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Programista potrafi wykazać różnicę między `resumeReview` a `retryReview` na tej samej historii rozmowy.

**Blocked by:** [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 21, 22

## Kryteria akceptacji

- [ ] `review:retry-model-error` doprowadza do końcowego `model_error`. Zwykłe wznowienie zwraca błąd bez nowego żądania, a jawne ponowienie może uzyskać raport w tej samej rozmowie.
- [ ] Przy ponowieniu zachowane są wejście i identyfikator review, a nowe żądanie jest odróżnialne od poprzedniego.
- [ ] `review:retry-completed` daje `RETRY_NOT_ALLOWED` po zapisaniu raportu. Ponowne odczytanie wyniku potwierdza brak zmian i dodatkowych wywołań modelu.

## Dowód wykonania

Zestawić statusy i liczniki po błędzie, wznowieniu i ponowieniu. Kontrolnie automatyczna próba po błędzie modelu musi zostać wykryta.
