# 08: Skill $verify do testowania i debugowania

Status: done

**Etap 2** — Scenariusze w node:test i skill $verify

**What to build:** Projektowy skill `$verify` prowadzi agenta od zgłoszonego problemu do odtworzenia go i sprawdzenia poprawki za pomocą `node:test` oraz istniejących poleceń projektu.

**Blocked by:** [04 — Wspólne polecenie sprawdzania projektu](04-wspolne-sprawdzenie.md), [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 12, 13

## Kryteria akceptacji

- [x] Skill jest dostępny samodzielnie i dla `full-throttle`. Pokazuje, jak znaleźć aktualne definicje testów po zachowaniu, nazwie lub prefiksie `review:`, `snapshot:` i `patch:`. Nie utrzymuje osobnej listy wszystkich przypadków.
- [x] Skill pokazuje, jak uruchomić jeden przypadek, grupę i cały zestaw przez `pnpm test`. Wyjaśnia, kiedy użyć `pnpm lint`, `pnpm typecheck` i `pnpm check`.
- [x] `tools/test.ts` wymaga jednego wykonanego testu o dokładnej nazwie lub co najmniej jednego dla prefiksu zakończonego dwukropkiem. Odrzuca puste dopasowanie, powtórzoną dokładną nazwę, pominięcie i TODO. Sam wynik pliku nie wystarcza do zaliczenia testu. Po błędzie wyboru agent sprawdza definicje i ponawia próbę.
- [x] Przy naprawie agent odtwarza błąd przed zmianą, powtarza ten sam przypadek po poprawce i sprawdza powiązane zachowania. Przed zakończeniem weryfikuje zintegrowane zmiany przez `pnpm check`.
- [x] Agent najpierw korzysta z istniejących testów. Nowy test wymaga konkretnej luki i wyraźnej zgody na jego napisanie. Skill nie dodaje własnego CLI ani nie rozszerza uprawnień agenta.

## Dowód wykonania

Potwierdzić wykonanie `review:success` po nazwie i przez grupę `review:`. Literówka oraz nieznana grupa mają zwrócić kod 1. Sprawdzić cały projekt poleceniem `pnpm check`.

## Comments

### Pierwotna próba bez kontroli w skrypcie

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

### Weryfikacja po zmianie `pnpm test`

[Skrypt](../../../tools/test.ts) sprawdza wykonanie przy użyciu zdarzeń `node:test`. [Skill](../../../.agents/skills/verify/SKILL.md) kieruje agenta do wspólnego polecenia. Na Node 25.8.0 i pnpm 12.10.1 uzyskano następujące wyniki.

| Polecenie | Wynik | Kod |
| --- | --- | --- |
| `pnpm test review:success` | Jeden `review:success` | 0 |
| `pnpm test review:` | Jeden `review:success`, bez dodatkowego wyniku pliku | 0 |
| `pnpm test 'still requires a valid commit SHA'` | Jeden test o podanej nazwie ze spacjami | 0 |
| `pnpm test review:sucess` | Brak dopasowania, komunikat wskazuje błędną nazwę | 1 |
| `pnpm test unknown:` | Brak grupy | 1 |
| `pnpm test 'review:.*'` | Brak dosłownej nazwy | 1 |
| `pnpm test review:success review:` | Błąd składni wywołania | 1 |
| `pnpm check` | Lint i typy poprawne, 12/12 testów przeszło | 0 |

W osobnym katalogu sprawdzono istniejące przykłady z [Node 25.8.0](https://github.com/nodejs/node/tree/v25.8.0/test/fixtures/test-runner/output). Dwie kopie `single.js` z nazwą `last test`, pominięty test z `skip-each-hooks.js` oraz błąd w `global_after_should_fail_the_test.js` dały po kodzie 1 w oddzielnych próbach. Dodatkowo na plikach z zadania 10 grupa `review:` objęła `review:crash-after-report` i `review:success` bez zmiany skryptu.
