# 08: Skill $verify do testowania i debugowania

Status: done

**Etap 2** — Scenariusze w node:test i skill $verify

**What to build:** Projektowy skill `$verify` prowadzi agenta od zgłoszonego problemu do odtworzenia go i sprawdzenia poprawki za pomocą `node:test` oraz istniejących poleceń projektu.

**Blocked by:** [04 — Wspólne polecenie sprawdzania projektu](04-wspolne-sprawdzenie.md), [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 12, 13

## Kryteria akceptacji

- [x] Skill jest dostępny samodzielnie i dla `full-throttle`. Pokazuje, jak znaleźć aktualne definicje testów po zachowaniu, nazwie lub prefiksie `review:`, `snapshot:` i `patch:`. Nie utrzymuje osobnej listy wszystkich przypadków.
- [x] Instrukcja zawiera sprawdzone przykłady uruchomienia pliku, pojedynczego przypadku i grupy przez `node --import tsx --test` z opcjonalnym `--test-name-pattern`. Wyjaśnia, kiedy użyć `pnpm lint`, `pnpm typecheck`, `pnpm test` i `pnpm check`.
- [x] Agent porównuje nazwy żądanych i wykonanych testów. Sam kod 0, nazwa pliku lub pominięty test nie potwierdzają wykonania. Po błędnym wyborze agent poprawia filtr i ponawia próbę.
- [x] Przy naprawie agent odtwarza błąd przed zmianą, powtarza ten sam przypadek po poprawce i sprawdza powiązane zachowania. Przed zakończeniem weryfikuje zintegrowane zmiany przez `pnpm check`.
- [x] Agent najpierw korzysta z istniejących testów. Nowy test wymaga konkretnej luki i wyraźnej zgody na jego napisanie. Skill nie dodaje własnego CLI ani nie rozszerza uprawnień agenta.

## Dowód wykonania

Pokazać polecenia i faktycznie wykonane nazwy dla `review:success` oraz grupy `review:`. Powtórzyć próbę z literówką i wykazać, że agent rozpoznał brak oczekiwanego przypadku mimo ewentualnego kodu 0.

## Comments

[Skill `$verify`](../../../.agents/skills/verify/SKILL.md) można wywołać bezpośrednio lub z `full-throttle`. Korzysta z istniejących poleceń i zachowuje zakres zgody użytkownika.

Na bazie `8761b2f` (Node v25.8.0) wyszukanie `resumeReview` w testach doprowadziło do asercji porównującej wynik wznowienia z wynikiem analizy. Polecenie `rg -n -g '*.test.ts' '(review:|snapshot:|patch:)\S'` wskazało jedną definicję z prefiksem `review:` — `review:success`. Skład grupy ustalamy z aktualnych definicji przy każdym uruchomieniu.

| Polecenie | Faktycznie wykonane przypadki | Wynik Node |
| --- | --- | --- |
| `node --import tsx --test packages/reviewer/test/review-success.test.ts` | `review:success` | `pass 1`, kod 0 |
| `node --import tsx --test --test-name-pattern='^review:success$' packages/reviewer/test/review-success.test.ts` | `review:success` | `pass 1`, kod 0 |
| `node --import tsx --test --test-name-pattern='^review:' 'packages/reviewer/test/**/*.test.ts'` | `review:success` | `pass 2`, kod 0. Drugi wpis to ścieżka `packages/reviewer/test/review-input.test.ts`. |
| `node --import tsx --test --test-name-pattern='^review:sucess$' packages/reviewer/test/review-success.test.ts` | Brak oczekiwanego `review:success` | `pass 1`, kod 0. Jedyny wpis to `packages/reviewer/test/review-success.test.ts`. |

Próbę z literówką odrzuciłem. Po ponowieniu polecenia dla pojedynczego przypadku z poprawionym filtrem `^review:success$` wynik zawierał `✔ review:success` i kod 0.

`pnpm check` zakończyło się powodzeniem. Lint i kontrola typów przeszły, a wszystkie 12 testów zaliczono bez pominięć.
