# 21: Reprezentowanie poprawnych stanów review w TypeScript

Status: ready-for-agent

**Etap 4** — Stan i zakończenie review

**What to build:** Etap postępu rozróżnia warianty typu. Kod rozpoczynania, wznowienia i ponawiania analizy może polegać na powiązaniu etapu z identyfikatorem żądania.

**Blocked by:** [11 — Odzyskiwanie review po awarii](11-odzyskiwanie-review.md), [12 — Jawne ponawianie analizy](12-ponawianie-analizy.md), [13 — Walidacja raportu i trwały limit korekt](13-walidacja-i-korekta.md)

**[Historyjki ze specyfikacji](../spec.md)** — 41, 42

## Kryteria akceptacji

- [ ] `preparing_snapshot` i `snapshot_ready` mają `requestId` równy `null`. `analyzing` wymaga `requestId` typu `string`. Po rozpoznaniu etapu TypeScript zna właściwy typ bez rzutowania.
- [ ] Przejście do analizy ustawia powiązane dane spójnie. Nie ma możliwości zapisania pośredniego wariantu przez niezależne, niesprawdzone przypisania.
- [ ] Odczyt trwałego stanu rozróżnia niespójne dane od poprawnego żądania jeszcze bez zapisanego wyniku. Nie wolno utracić pierwszeństwa gotowego raportu ani rozpocząć nowej analizy z uszkodzonego stanu.
- [ ] Start, kontynuacja po anulowaniu, jawne ponowienie i limit korekty zachowują dotychczasowe działanie. Brak automatycznego usuwania danych i infrastruktury migracyjnej dla dawnych baz.

## Dowód wykonania

Diagnostyka TypeScript dla próby zbudowania `analyzing` z `null` w odizolowanym przykładzie, poprawny typecheck repozytorium i wyniki scenariuszy 11–13. Wykazać odrzucenie niespójnych danych przy odczycie.
