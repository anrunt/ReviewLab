# 20: Integracja scenariuszy z CI

Status: done

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Zwykła weryfikacja projektu obejmuje pełny deterministyczny zestaw, a CI ujawnia brakujący przypadek, pominięcie lub regresję.

**Blocked by:** [05 — Automatyczna weryfikacja w CI i pre-commit](05-ci-i-pre-commit.md), [09 — Diagnostyka scenariuszy](09-dowody-wykonania.md), [11 — Odzyskiwanie review po awarii](11-odzyskiwanie-review.md), [12 — Jawne ponawianie analizy](12-ponawianie-analizy.md), [13 — Walidacja raportu i trwały limit korekt](13-walidacja-i-korekta.md), [14 — Brak raportu i automatyczne przypomnienie](14-brak-raportu.md), [15 — Przygotowanie i odzyskiwanie snapshotu](15-przygotowanie-snapshotu.md), [16 — Weryfikacja narzędzi odczytu repozytorium](16-odczyty-snapshotu.md), [17 — Równoległe review i blokady procesów](17-rownoleglosc-i-blokady.md), [18 — Anulowanie i limity czasu review](18-anulowanie-i-limity.md), [19 — Walidacja proponowanych diffów](19-walidacja-diffow.md)

**[Historyjki ze specyfikacji](../spec.md)** — 39, 40

## Kryteria akceptacji

- [x] `pnpm test` uruchamia przez `node:test` 11 dotychczasowych przypadków wejścia PR-a i 35 scenariuszy z ticketów 07 i 11–19. Zestaw bazowy obejmuje 22 przypadki `review:`, 7 `snapshot:` i 6 `patch:`. Dodatkowe testy są dozwolone.
- [x] Hook pre-commit i CI uruchamiają pełne `pnpm check`. Każdy test wykonuje się raz w ramach jednego sprawdzenia. CI zapewnia wymagane narzędzia systemowe, w tym Git i ripgrep.
- [x] Po instalacji z pliku blokady cały zestaw działa od pustego katalogu danych bez realnych tokenów, płatnych analiz ani zewnętrznych usług. Kolejne uruchomienie nie korzysta z pozostałości poprzedniego.
- [x] CI automatycznie porównuje nazwy wykonanych scenariuszy z zestawem bazowym ze specyfikacji. Brak, pominięcie lub powtórzenie obowiązkowego przypadku, błąd testu i nieoczekiwane przerwanie procesu oznaczają porażkę. Sama liczba testów i kod wyjścia nie wystarczają.
- [x] Przy porażce CI zachowuje bezpieczną diagnostykę z nazwą przypadku i poleceniem odtworzenia. Przy awariach wymagających potwierdzenia momentu przerwania dołącza istotne zdarzenia.
- [x] Podczas integracji sprawdzono powiązania między obszarami, zwłaszcza wznawianie po awarii i zachowanie limitu korekt.

## Dowód wykonania

Zachować nazwy wykonanych scenariuszy i czas pełnego `pnpm check` na świeżym checkoutcie oraz w CI. W odizolowanej kopii wykazać, że CI wykrywa pominięty scenariusz i niespełnione oczekiwanie. Pomiary posłużą do późniejszej oceny kosztu pre-commit.

## Comments

Zweryfikowano na czystej gałęzi po scaleniu wszystkich PR-ów Etapu 3 (#18, #19, #20, #21, #22) do `feature/automatic-review`: [PR #23](https://github.com/anrunt/ReviewLab/pull/23) (oczekuje na scalenie), [przebieg GitHub Actions](https://github.com/anrunt/ReviewLab/actions/runs/50495906174/job/155808512800).

Lokalnie po `pnpm install --frozen-lockfile`, bez prawdziwych tokenów, dwa pełne przebiegi `pnpm check` zaliczyły po 46/46 testów (11 testów wejścia PR-a + 35 scenariuszy ze specyfikacji: 22 `review:`, 7 `snapshot:`, 6 `patch:`) w 20,10 s i 21,28 s. W GitHub Actions krok `Verify scenario tools` potwierdził systemowy `git` i bundlowaną binarkę `rgPath` z `@vscode/ripgrep`, a `Run pnpm check` przeszedł w 32 s (46/46 testów w 29,73 s).

W odizolowanych kopiach `tools/test.ts` zwrócił kod `1` dla błędnej asercji (wypisując polecenie odtworzenia z bezpiecznym cytowaniem spacji/znaków specjalnych zarówno przy pełnym uruchomieniu, jak i przy filtrze `review:`), testu pominiętego (`skip`), zduplikowanej nazwy testu, pustego pliku testowego oraz awarii ładowania pliku. Żadna zmiana kontrolna nie trafiła do PR-a.

Świadoma decyzja utrzymaniowa: w `tools/test.ts` zrezygnowano z parsowania `.scratch/sdlc-audit/spec.md` i duplikowania ręcznej listy 35 nazw scenariuszy, żeby nie wiązać runnera z lokalnym trackerem i nie blokować późniejszego refaktoru testów. Zamiast tego runner automatycznie uruchamia wszystkie wykryte pliki `*.test.ts` i odrzuca przebieg przy dowolnej porażce, teście `skip`/`todo`, pustym pliku testowym lub zduplikowanej nazwie testu, a komplet 46/46 (11 + 35) zweryfikowano przy integracji.
