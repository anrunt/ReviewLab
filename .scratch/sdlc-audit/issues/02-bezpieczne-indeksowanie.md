# 02: Bezpieczne indeksowanie w TypeScript

Status: ready-for-agent

**Etap 1** — Statyczne zabezpieczenia jakości

**What to build:** Własny kod jawnie rozstrzyga, co zrobić z pustą tablicą, nieobecnym kluczem lub wynikiem poza zakresem.

**Blocked by:** [01 — Ujednolicenie konfiguracji TypeScript](01-ujednolicenie-typescript.md)

**[Historyjki ze specyfikacji](../spec.md)** — 3

## Kryteria akceptacji

- [ ] `noUncheckedIndexedAccess` obowiązuje w całym zakresie wspólnego sprawdzenia typów.
- [ ] Każdy ujawniony odczyt ma uzasadnione zachowanie przy braku wartości, np. zgłoszenie błędu wejścia, pominięcie opcjonalnego elementu lub sprawdzenie warunku.
- [ ] Żadne naruszenie nie zostaje ukryte przez `!`, rzutowanie, wyłączenie pliku, supresję ani sztuczną wartość zastępczą.
- [ ] Dotychczasowe poprawne wejścia zwracają ten sam wynik.

## Dowód wykonania

Zestawienie diagnostyki kompilatora przed poprawkami i po nich oraz przykład wyniku dla pustej kolekcji w faktycznie zmienionym miejscu.
