# 13: Walidacja raportu i trwały limit korekt

Status: ready-for-agent

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Pięć przypadków przeprowadza raport przez rzeczywiste narzędzie `submit_review_report`, walidację, komunikaty diagnostyczne i utrwalenie wyniku.

**Blocked by:** [08 — CLI do uruchamiania scenariuszy](08-cli-verify.md), [10 — Przerwanie i wznowienie procesu w scenariuszu](10-restart-procesu.md)

**[Historyjki ze specyfikacji](../spec.md)** — 23, 24, 25

## Kryteria akceptacji

- [ ] `review:invalid-report` odrzuca m.in. wymagane teksty z samych spacji, błędną lokalizację i niepoprawną propozycję naprawy. Diagnostyka wskazuje przyczynę, a odrzucony raport nie zostaje zapisany jako wynik.
- [ ] `review:correction-success` przekazuje błędy do tej samej rozmowy i przyjmuje pełny poprawiony raport. Pusta lista problemów jest dozwolona.
- [ ] `review:correction-exhausted` po drugim odrzuceniu kończy się błędem bez trzeciej próby. Wznowienie i jawne ponowienie nie obchodzą limitu.
- [ ] `review:correction-after-restart` przerywa pracę po utrwaleniu pierwszego odrzucenia. Po wznowieniu pozostaje dokładnie jedna możliwość poprawienia raportu.
- [ ] `review:technical-failure` wymusza awarię techniczną podczas obsługi raportu. Wynik nie udaje odrzucenia przez walidator, a licznik odrzuceń nie rośnie.

## Dowód wykonania

Porównać diagnostykę, liczbę odrzuceń i zapisany wynik przed restartem i po nim. Kontrolnie dodatkowa próba korekty ma zostać wykryta.
