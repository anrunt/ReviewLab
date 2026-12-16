# 20: Integracja scenariuszy z CI

Status: ready-for-agent

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Zwykła weryfikacja projektu obejmuje pełny deterministyczny zestaw, a CI ujawnia brakujący przypadek, pominięcie lub regresję.

**Blocked by:** [05 — Automatyczna weryfikacja w CI i pre-commit](05-ci-i-pre-commit.md), [09 — Dowody wykonania i raportowanie błędów](09-dowody-wykonania.md), [11 — Odzyskiwanie review po awarii](11-odzyskiwanie-review.md), [12 — Jawne ponawianie analizy](12-ponawianie-analizy.md), [13 — Walidacja raportu i trwały limit korekt](13-walidacja-i-korekta.md), [14 — Brak raportu i automatyczne przypomnienie](14-brak-raportu.md), [15 — Przygotowanie i odzyskiwanie snapshotu](15-przygotowanie-snapshotu.md), [16 — Weryfikacja narzędzi odczytu repozytorium](16-odczyty-snapshotu.md), [17 — Równoległe review i blokady procesów](17-rownoleglosc-i-blokady.md), [18 — Anulowanie i limity czasu review](18-anulowanie-i-limity.md), [19 — Walidacja proponowanych diffów](19-walidacja-diffow.md)

**[Historyjki ze specyfikacji](../spec.md)** — 39, 40

## Kryteria akceptacji

- [ ] `pnpm verify --list` i `pnpm verify --all` obejmują 35 uzgodnionych przypadków z ticketów 07 i 11–19. Grupy `review`, `snapshot` i `patch` mają odpowiednio 22, 7 i 6 przypadków w pierwszym zestawie.
- [ ] `pnpm check` obejmuje dotychczasowe testy i scenariusze dokładnie raz w ramach jednego uruchomienia. CI zapewnia wymagane narzędzia systemowe, w tym Git i ripgrep.
- [ ] Po instalacji z pliku blokady cały zestaw działa od pustego katalogu danych bez realnych tokenów, płatnych analiz ani zewnętrznych usług. Kolejne uruchomienie nie korzysta z pozostałości poprzedniego.
- [ ] CI zgłasza niepowodzenie dla błędów, pominięcia obowiązkowego przypadku i przerwanego procesu. Zachowuje oczyszczony wynik z nazwą scenariusza, chronologią i poleceniem odtworzenia.
- [ ] Podczas integracji sprawdzono powiązania między obszarami, zwłaszcza wznawianie po awarii i zachowanie limitu korekt.

## Dowód wykonania

Wynik pełnego przebiegu na świeżym checkoutcie i w CI z identyfikatorami wykonanych scenariuszy. Wymuszona rozbieżność w jednym przypadku daje niezerowy wynik i czytelny artefakt.
