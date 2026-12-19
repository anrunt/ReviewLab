# 21: Reprezentowanie poprawnych stanów review w TypeScript

Status: done

**Etap 4** — Stan i zakończenie review

**What to build:** Etap postępu rozróżnia warianty typu. Kod rozpoczynania, wznowienia i ponawiania analizy może polegać na powiązaniu etapu z identyfikatorem żądania.

**Blocked by:** [11 — Odzyskiwanie review po awarii](11-odzyskiwanie-review.md), [12 — Jawne ponawianie analizy](12-ponawianie-analizy.md), [13 — Walidacja raportu i trwały limit korekt](13-walidacja-i-korekta.md)

**[Historyjki ze specyfikacji](../spec.md)** — 41, 42

## Kryteria akceptacji

- [x] `preparing_snapshot` i `snapshot_ready` mają `requestId` równy `null`. `analyzing` wymaga `requestId` typu `string`. Po rozpoznaniu etapu TypeScript zna właściwy typ bez rzutowania.
- [x] Przejście do analizy ustawia powiązane dane spójnie. Nie ma możliwości zapisania pośredniego wariantu przez niezależne, niesprawdzone przypisania.
- [x] Odczyt trwałego stanu rozróżnia niespójne dane od poprawnego żądania jeszcze bez zapisanego wyniku. Nie wolno utracić pierwszeństwa gotowego raportu ani rozpocząć nowej analizy z uszkodzonego stanu.
- [x] Start, kontynuacja po anulowaniu, jawne ponowienie i limit korekty zachowują dotychczasowe działanie. Brak automatycznego usuwania danych i infrastruktury migracyjnej dla dawnych baz.

## Dowód wykonania

Diagnostyka TypeScript dla próby zbudowania `analyzing` z `null` w odizolowanym przykładzie, poprawny typecheck repozytorium i wyniki scenariuszy 11–13. Wykazać odrzucenie niespójnych danych przy odczycie.

## Comments

Zaimplementowano unię z dyskryminatorem `ReviewProgress` (opartą o `reviewProgressSchema` w `packages/reviewer/src/review-state.ts`) przy zachowaniu dotychczasowego płaskiego formatu `ReviewDoc` (`version: 4`, bez migracji i kasowania danych). Zmiany etapu przechodzą przez `setReviewProgress`, odczyt stanu z SQLite i transakcje walidują spójność par `stage`/`requestId`, a `resumeReview` oraz `retryReview` przekazują zawężony `requestId: string` bez rzutowania.

Dowód wykonania:
- Odizolowana diagnostyka TypeScript dla `const invalidProgress: ReviewProgress = { stage: "analyzing", requestId: null }`: `error TS2322: Type 'null' is not assignable to type 'string'`.
- `pnpm check`: `oxlint` 0 błędów i 0 ostrzeżeń, `tsc --noEmit` bez błędów, `pnpm test` 46/46 testów zaliczonych (w tym wszystkie scenariusze 11–13).
- Jednorazowa weryfikacja na rzeczywistej bazie SQLite:
  - `analyzing` + `requestId: null` → `CONVERSATION_FAILED` (`The saved review state is inconsistent.`), wywołania modelu: 0;
  - `snapshot_ready` + `requestId: "review-1:analysis:1"` → `CONVERSATION_FAILED` (`The saved review state is inconsistent.`), wywołania modelu: 0;
  - poprawny stan `analyzing` + `requestId` + `report: null` bez zapisanego submission → `resumeReview` kończy analizę poprawnie (1 wywołanie modelu);
  - zapisany raport przy `analyzing` + `requestId` → `resumeReview` zwraca zapisany raport z pierwszeństwem (+0 wywołań modelu).
