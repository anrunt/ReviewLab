# 29: Autonomiczna realizacja i delegowanie zadań

Status: done

**Etap 6** — Skill full-throttle

**What to build:** Po akceptacji agent prowadzący realizuje kolejne grupy zadań, deleguje niezależne części, sprawdza dowody i aktualizuje lokalny tracker.

**Blocked by:** [08 — Skill $verify do testowania i debugowania](08-skill-verify.md), [20 — Integracja scenariuszy z CI](20-verify-w-ci.md), [28 — Automatyczne planowanie realizacji funkcjonalności](28-full-throttle-plan.md)

**[Historyjki ze specyfikacji](../spec.md)** — 57, 58, 59

## Kryteria akceptacji

- [x] Każdy wykonawca otrzymuje zakres, zależności, granice zmian, oczekiwany dowód, właściwe polecenia i udzielone uprawnienia. Prace kolidujące są porządkowane, a cudze zmiany pozostają zachowane.
- [x] Wykonawcy korzystają z `$verify`, żeby odtworzyć problemy, dobrać istniejące testy i potwierdzić wykonanie właściwych przypadków. Poprawiają błędy w zatwierdzonym zakresie.
- [x] Agent prowadzący sprawdza zintegrowane zmiany przez `pnpm check`. Pełny zestaw scenariuszy uruchamia się w ramach `pnpm test` bez dodatkowego przebiegu po integracji.
- [x] Dopiero po potwierdzeniu kryteriów i wyniku integracji agent zaznacza spełnione kryteria, zapisuje dowód w `Comments` i ustawia `done`. Błąd pozostawia zadanie otwarte i nie odblokowuje zależnych prac.
- [x] Po każdej grupie agent ponownie odczytuje tracker, podejmuje nowo dostępne zadania w zakresie i kończy przy braku dalszej pracy. Nie wykonuje niedozwolonych operacji ani nie ponawia bez końca nieskutecznej próby.
- [x] Do użytkownika wracają istotne nierozstrzygnięte decyzje, zmiany zakresu i brakujące uprawnienia. Raport końcowy zawiera wykonane zadania, sprawdzone zachowania, dowody, porażki, blokady oraz nowe możliwości pracy.

## Dowód wykonania

Historia zatwierdzonego przebiegu z delegowaniem, wynikami przed i po integracji, zmianą gotowości oraz decyzją pozostawioną użytkownikowi. Pokazać zachowanie przy braku zgody na commit.

## Comments

Po zatwierdzeniu planu lider zlecił Gemini 4 Neon (`high`) przez T3 `delegate_task` zmianę wyłącznie [SKILL.md](../../../.agents/skills/full-throttle/SKILL.md). Wykonawca pracował w osobnym worktree na `d7f908d`. Lider równolegle przygotował [execution.md](../../../.agents/skills/full-throttle/execution.md).

- Przed integracją wykonawca zgodnie z `$verify` sprawdził pokrycie. Istniejące testy nie obejmują instrukcji Markdown. `git diff --check` i `quick_validate.py` przeszły.
- Po powiadomieniu z T3 lider odebrał wynik przez `task_status`, porównał bazę i diff, połączył zmiany lokalnie i sprawdził odnośnik do instrukcji wykonania. Walidacja skilla i `pnpm check` przeszły. Lint i typy bez błędów, 47/47 testów zaliczonych w jednym przebiegu.
- Na kopii trackera przed zmianą gotowy był 29, a 30 czekał na 29. Po zapisaniu dowodów i ustawieniu `done` dla 29 walidacja przeszła, a 30 stał się gotowy. Lider zatrzymał się na granicy zatwierdzonego zakresu.
- Użytkownik zachował decyzję o commicie i publikacji. Zmiany pozostały lokalne, bez commita i pushu.

Próba obejmowała jedno rzeczywiste delegowanie. Niezależną próbę całego przebiegu z kontrolowaną porażką i ponownym uruchomieniem obejmuje [ticket 30](30-full-throttle-proba.md).
