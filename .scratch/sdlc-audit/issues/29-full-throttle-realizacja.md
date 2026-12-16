# 29: Autonomiczna realizacja i delegowanie zadań

Status: ready-for-agent

**Etap 6** — Skill full-throttle

**What to build:** Po akceptacji agent prowadzący realizuje kolejne grupy zadań, deleguje niezależne części, sprawdza dowody i aktualizuje lokalny tracker.

**Blocked by:** [08 — Skill $verify do testowania i debugowania](08-skill-verify.md), [20 — Integracja scenariuszy z CI](20-verify-w-ci.md), [28 — Automatyczne planowanie realizacji funkcjonalności](28-full-throttle-plan.md)

**[Historyjki ze specyfikacji](../spec.md)** — 57, 58, 59

## Kryteria akceptacji

- [ ] Każdy wykonawca otrzymuje zakres, zależności, granice zmian, oczekiwany dowód, właściwe polecenia i udzielone uprawnienia. Prace kolidujące są porządkowane, a cudze zmiany pozostają zachowane.
- [ ] Wykonawcy korzystają z `$verify`, żeby odtworzyć problemy, dobrać istniejące testy i potwierdzić wykonanie właściwych przypadków. Poprawiają błędy w zatwierdzonym zakresie.
- [ ] Agent prowadzący sprawdza zintegrowane zmiany przez `pnpm check`. Pełny zestaw scenariuszy uruchamia się w ramach `pnpm test` bez dodatkowego przebiegu po integracji.
- [ ] Dopiero po potwierdzeniu kryteriów i wyniku integracji agent zaznacza spełnione kryteria, zapisuje dowód w `Comments` i ustawia `done`. Błąd pozostawia zadanie otwarte i nie odblokowuje zależnych prac.
- [ ] Po każdej grupie agent ponownie odczytuje tracker, podejmuje nowo dostępne zadania w zakresie i kończy przy braku dalszej pracy. Nie wykonuje niedozwolonych operacji ani nie ponawia bez końca nieskutecznej próby.
- [ ] Do użytkownika wracają istotne nierozstrzygnięte decyzje, zmiany zakresu i brakujące uprawnienia. Raport końcowy zawiera wykonane zadania, sprawdzone zachowania, dowody, porażki, blokady oraz nowe możliwości pracy.

## Dowód wykonania

Historia zatwierdzonego przebiegu z delegowaniem, wynikami przed i po integracji, zmianą gotowości oraz decyzją pozostawioną użytkownikowi. Pokazać zachowanie przy braku zgody na commit.
