# 02: Bezpieczne indeksowanie w TypeScript

Status: done

**Etap 1** — Statyczne zabezpieczenia jakości

**What to build:** Własny kod jawnie rozstrzyga, co zrobić z pustą tablicą, nieobecnym kluczem lub wynikiem poza zakresem.

**Blocked by:** [01 — Ujednolicenie konfiguracji TypeScript](01-ujednolicenie-typescript.md)

**[Historyjki ze specyfikacji](../spec.md)** — 3

## Kryteria akceptacji

- [x] `noUncheckedIndexedAccess` obowiązuje w całym zakresie wspólnego sprawdzenia typów.
- [x] Każdy ujawniony odczyt ma uzasadnione zachowanie przy braku wartości, np. zgłoszenie błędu wejścia, pominięcie opcjonalnego elementu lub sprawdzenie warunku.
- [x] Żadne naruszenie nie zostaje ukryte przez `!`, rzutowanie, wyłączenie pliku, supresję ani sztuczną wartość zastępczą.
- [x] Dotychczasowe poprawne wejścia zwracają ten sam wynik.

## Dowód wykonania

Zestawienie diagnostyki kompilatora przed poprawkami i po nich oraz przykład wyniku dla pustej kolekcji w faktycznie zmienionym miejscu.

## Comments

[PR #8](https://github.com/anrunt/ReviewLab/pull/8) scalono z `sdlc-audit/01-typescript`. W chwili zamykania zadania zmiany nie były jeszcze dostępne na `feature/automatic-review`.

Według opisu PR-a po włączeniu `noUncheckedIndexedAccess` kompilator zgłosił 13 błędów, a po poprawkach żadnego. Lint i wszystkie 11 testów przeszły. Polecenie `auth logout` bez nazwy dostawcy wyświetliło sposób użycia i zakończyło się kodem 1 przed odczytem danych dostępowych.
