# 08: Skill $verify do testowania i debugowania

Status: ready-for-agent

**Etap 2** — Scenariusze w node:test i skill $verify

**What to build:** Projektowy skill `$verify` prowadzi agenta od zgłoszonego problemu do odtworzenia go i sprawdzenia poprawki za pomocą `node:test` oraz istniejących poleceń projektu.

**Blocked by:** [04 — Wspólne polecenie sprawdzania projektu](04-wspolne-sprawdzenie.md), [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 12, 13

## Kryteria akceptacji

- [ ] Skill jest dostępny samodzielnie i dla `full-throttle`. Pokazuje, jak znaleźć aktualne definicje testów po zachowaniu, nazwie lub prefiksie `review:`, `snapshot:` i `patch:`. Nie utrzymuje osobnej listy wszystkich przypadków.
- [ ] Instrukcja zawiera sprawdzone przykłady uruchomienia pliku, pojedynczego przypadku i grupy przez `node --import tsx --test` z opcjonalnym `--test-name-pattern`. Wyjaśnia, kiedy użyć `pnpm lint`, `pnpm typecheck`, `pnpm test` i `pnpm check`.
- [ ] Agent porównuje nazwy żądanych i wykonanych testów. Sam kod 0, nazwa pliku lub pominięty test nie potwierdzają wykonania. Po błędnym wyborze agent poprawia filtr i ponawia próbę.
- [ ] Przy naprawie agent odtwarza błąd przed zmianą, powtarza ten sam przypadek po poprawce i sprawdza powiązane zachowania. Przed zakończeniem weryfikuje zintegrowane zmiany przez `pnpm check`.
- [ ] Agent najpierw korzysta z istniejących testów. Nowy test wymaga konkretnej luki i wyraźnej zgody na jego napisanie. Skill nie dodaje własnego CLI ani nie rozszerza uprawnień agenta.

## Dowód wykonania

Pokazać polecenia i faktycznie wykonane nazwy dla `review:success` oraz grupy `review:`. Powtórzyć próbę z literówką i wykazać, że agent rozpoznał brak oczekiwanego przypadku mimo ewentualnego kodu 0.
