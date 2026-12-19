# 12: Jawne ponawianie analizy

Status: done

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Programista potrafi wykazać różnicę między `resumeReview` a `retryReview` na tej samej historii rozmowy.

**Blocked by:** [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 21, 22

## Kryteria akceptacji

- [x] `review:retry-model-error` doprowadza do końcowego `model_error`. Zwykłe wznowienie zwraca błąd bez nowego żądania, a jawne ponowienie może uzyskać raport w tej samej rozmowie.
- [x] Przy ponowieniu zachowane są wejście i identyfikator review, a nowe żądanie jest odróżnialne od poprzedniego.
- [x] `review:retry-completed` daje `RETRY_NOT_ALLOWED` po zapisaniu raportu. Ponowne odczytanie wyniku potwierdza brak zmian i dodatkowych wywołań modelu.

## Dowód wykonania

Zestawić statusy i liczniki po błędzie, wznowieniu i ponowieniu. Kontrolnie automatyczna próba po błędzie modelu musi zostać wykryta.

## Comments

Scalono do `feature/automatic-review` w [PR #20](https://github.com/anrunt/ReviewLab/pull/20). Zweryfikowano ponownie po pełnej integracji Etapu 3 w [PR #23](https://github.com/anrunt/ReviewLab/pull/23) ([przebieg GitHub Actions](https://github.com/anrunt/ReviewLab/actions/runs/50495906174/job/155808512800)).

Po błędzie modelu zwykłe wznowienie nie wysłało nowego żądania; jawne ponowienie wysłało jedno i zachowało rozmowę oraz wejście. W ukończonym review retry zostało odrzucone, a potem odzyskano ten sam raport: przyrosty 1/0/0.

Wybrana reprodukcja: `pnpm test review:retry-model-error`.
