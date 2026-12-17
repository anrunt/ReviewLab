# 07: Deterministyczne wykonanie pełnego review

Status: done

**Etap 2** — Scenariusze w node:test i skill $verify

**What to build:** Scenariusz `review:success` prowadzi od syntetycznego PR-a przez narzędzia modelu do raportu, który można odczytać po zamknięciu procesu analizy.

**Blocked by:** None (can start immediately)

**[Historyjki ze specyfikacji](../spec.md)** — 10, 11

## Kryteria akceptacji

- [x] Punktem wejścia jest publiczny silnik review. Kontrolowane odpowiedzi HTTP zawierają dane PR-a, pliki, SHA i archiwum. `fauxProvider` i `fauxToolCall` z pi-ai odtwarzają znaną sekwencję odczytu i wysłania raportu.
- [x] Rzeczywiste pi-durable, SQLite, system plików i walidacja raportu obsługują wykonanie. Odpowiedź narzędzia zawiera znaną treść ze snapshotu.
- [x] Wynik zawiera oczekiwany raport. Snapshot znika, wejście i rozmowa pozostają, a ponowne otwarcie tego review zwraca ten sam raport bez kolejnego żądania modelu.
- [x] Każdy przebieg używa własnego katalogu danych i syntetycznych poświadczeń. Próba nieprzewidzianego ruchu zewnętrznego kończy scenariusz błędem.
- [x] Wykorzystano mechanizmy bibliotek oraz minimalną konfigurację na granicy silnika. Kod produkcyjny nie rozgałęzia się według trybu testowego.

## Dowód wykonania

Dwa przebiegi przez `node:test` od pustego katalogu danych. Zachować porównanie raportu z oczekiwanym wynikiem i liczniki żądań przed ponownym otwarciem oraz po nim.

## Comments

W gałęzi `sdlc-audit/07-review-success` dodano [review:success](../../../packages/reviewer/test/review-success.test.ts). Silnik działa bez zmian. Test kontroluje HTTP oraz dostawcę modelu i jego poświadczenia. Każde uruchomienie tworzy prywatny katalog domowy i usuwa go po zakończeniu.

| Uruchomienie przez `node --import tsx --test` | Wynik | Raport po analizie i po wznowieniu | Żądania modelu przed → po |
| --- | --- | --- | --- |
| `packages/reviewer/test/review-success.test.ts` | 1/1 | oba zgodne z oczekiwanym raportem o zerowym limicie | 2 → 2 |
| `--test-name-pattern='^review:success$' packages/reviewer/test/review-success.test.ts` | 1/1 | oba zgodne z tym samym wzorcem | 2 → 2 |

Asercje potwierdziły treść odczytu pliku, usunięcie snapshotu, zachowanie danych PR-a, promptu i wyniku narzędzia w rozmowie po ponownym otwarciu bazy. Żadne nieprzewidziane żądanie HTTP nie wystąpiło. `pnpm check` zaliczyło lint, kontrolę typów i 12/12 testów.
