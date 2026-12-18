# 09: Diagnostyka scenariuszy

Status: done

**Etap 2** — Scenariusze w node:test i skill $verify

**What to build:** Na przykładzie `review:success` pokazać, jak z wyniku `node:test` rozpoznać niespełnione oczekiwanie i odtworzyć problem.

**Blocked by:** [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 14, 15, 16

## Kryteria akceptacji

- [x] Wykorzystujemy standardowy wynik `node:test` i komunikaty asercji. Przy porażce można ustalić nazwę przypadku, oczekiwanie i obserwację oraz podać polecenie odtworzenia.
- [x] Scenariusz pokazuje liczniki lub kolejność zdarzeń tylko wtedy, gdy są potrzebne do potwierdzenia zachowania, np. braku dodatkowego wywołania modelu po ponownym otwarciu review.
- [x] Wynik nie zawiera poświadczeń, surowych nagłówków, prywatnego kodu ani pełnej historii rozmowy. Sprawdzono to z rozpoznawalną sztuczną wartością.
- [x] Nie wymagamy własnego formatu JSON, osobnego programu raportującego ani pełnej historii każdego poprawnego przebiegu.

## Dowód wykonania

Zachować standardowy wynik sukcesu i kontrolowanej porażki `review:success` wraz z komendą odtworzenia. Niespełnione oczekiwanie daje niezerowy kod wyjścia.

## Comments

W [review:success](../../../packages/reviewer/test/review-success.test.ts) druga odpowiedź `fauxProvider` zapamiętuje ostatnią wiadomość otrzymaną przez model. Asercje wykonuje po analizie sam test. Dzięki temu rozbieżność w odczycie pliku trafia do `node:test` jako konkretna porażka asercji. Pi przechwytywał wyjątki rzucane w funkcji odpowiedzi i silnik zwracał `MODEL_ERROR`.

### Uruchomienie z katalogu głównego

```sh
pnpm test review:success
pnpm test review:
pnpm check
```

Po włączeniu [polecenia z zadania 08](08-skill-verify.md) na Node 25.8.0 pierwsze dwa wywołania uruchomiły po jednym `review:success`. Na tej gałęzi to jedyny scenariusz grupy. Literówka w `pnpm test review:sucess` dała kod 1 i komunikat o braku dopasowania.

### Pierwotne próby diagnostyki

W obu próbach tymczasowo oznaczono token GitHuba (`AUDIT09_TOKEN`), nagłówek odpowiedzi `x-audit-probe` (`AUDIT09_HEADER`), treść pliku (`0 AUDIT09_CODE\n`), opis PR-a (`AUDIT09_PR`), prompt systemowy (`AUDIT09_PROMPT`) i podsumowanie raportu (`AUDIT09_REPORT`). Przeszukanie połączonych stdout i stderr z obu uruchomień dało zero wystąpień znaczników, `authorization`, `x-audit-probe` i `application/vnd.github`. Porównania danych PR-a, treści pliku, promptu i raportu przekazują do asercji wyłącznie wynik logiczny.

### Sukces z oznaczonymi danymi (kod wyjścia 0)

```text
✔ review:success (191.051674ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1185.637658
```

Licznik wywołań modelu wyniósł 2 po analizie i 2 po wznowieniu. Test sprawdza tę równość bez drukowania historii rozmowy.

### Kontrolowana porażka (kod wyjścia 1)

Aby ją odtworzyć, w `mockGitHub` zmień tylko ostatni argument `writeFile` z `content` na `"1 AUDIT09_CODE_CHANGED\n"` i uruchom to samo polecenie. Wartość oczekiwana pozostaje bez zmian. Narzędzie zwróciło inną treść, więc porównanie dało `false` przy oczekiwanym `true`. W poniższym wyniku zastąpiono lokalną ścieżkę katalogu głównego przez `<repo>`.

```text
✖ review:success (185.013704ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1253.202824

✖ failing tests:

test at packages/reviewer/test/review-success.test.ts:1:1199
✖ review:success (185.013704ms)
  AssertionError [ERR_ASSERTION]: read_repo_snapshot_file must return the exact snapshot text
      at TestContext.<anonymous> (<repo>/packages/reviewer/test/review-success.test.ts:67:10)
      at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
      at async Test.run (node:internal/test_runner/test:1208:7)
      at async startSubtestAfterBootstrap (node:internal/test_runner/harness:385:3) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: false,
    expected: true,
    operator: '==',
    diff: 'simple'
  }
```

Po usunięciu kontrolowanej awarii i znaczników ponowne uruchomienie `review:success` dało 1/1 i kod 0. `pnpm check` zakończyło się kodem 0. Lint i kontrola typów przeszły, a `node:test` zaliczył 12/12 testów bez pominięć.
