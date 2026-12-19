# 13: Walidacja raportu i trwały limit korekt

Status: done

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Pięć przypadków przeprowadza raport przez rzeczywiste narzędzie `submit_review_report`, walidację, komunikaty diagnostyczne i utrwalenie wyniku.

**Blocked by:** [10 — Przerwanie i wznowienie procesu w scenariuszu](10-restart-procesu.md)

**[Historyjki ze specyfikacji](../spec.md)** — 23, 24, 25

## Kryteria akceptacji

- [x] `review:invalid-report` odrzuca m.in. wymagane teksty z samych spacji, błędną lokalizację i niepoprawną propozycję naprawy. Diagnostyka wskazuje przyczynę, a odrzucony raport nie zostaje zapisany jako wynik.
- [x] `review:correction-success` przekazuje błędy do tej samej rozmowy i przyjmuje pełny poprawiony raport. Pusta lista problemów jest dozwolona.
- [x] `review:correction-exhausted` po drugim odrzuceniu kończy się błędem bez trzeciej próby. Wznowienie i jawne ponowienie nie obchodzą limitu.
- [x] `review:correction-after-restart` przerywa pracę po utrwaleniu pierwszego odrzucenia. Po wznowieniu pozostaje dokładnie jedna możliwość poprawienia raportu.
- [x] `review:technical-failure` wymusza awarię techniczną podczas obsługi raportu. Wynik nie udaje odrzucenia przez walidator, a licznik odrzuceń nie rośnie.

## Dowód wykonania

Porównać diagnostykę, liczbę odrzuceń i zapisany wynik przed restartem i po nim. Kontrolnie dodatkowa próba korekty ma zostać wykryta.

## Comments

Scalono do `feature/automatic-review` w [PR #18](https://github.com/anrunt/ReviewLab/pull/18). Zweryfikowano ponownie po pełnej integracji Etapu 3 w [PR #23](https://github.com/anrunt/ReviewLab/pull/23) ([przebieg GitHub Actions](https://github.com/anrunt/ReviewLab/actions/runs/50495906174/job/155808512800)).

Przypadki walidacji odrzucają puste teksty, złą lokalizację i wadliwy diff, sprawdzają treść komunikatu zwrotnego oraz dopuszczają pełną korektę z pustą listą problemów. Po restarcie odrzucenia 1 → 2 bez trzeciej próby. Awaria odczytu snapshotu zostawia techniczny kod i 0 odrzuceń.

Wybrana reprodukcja: `pnpm test review:correction-after-restart`.
