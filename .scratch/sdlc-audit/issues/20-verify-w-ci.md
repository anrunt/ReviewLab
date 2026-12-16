# 20: Integracja scenariuszy z CI

Status: ready-for-agent

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Zwykła weryfikacja projektu obejmuje pełny deterministyczny zestaw, a CI ujawnia brakujący przypadek, pominięcie lub regresję.

**Blocked by:** [05 — Automatyczna weryfikacja w CI i pre-commit](05-ci-i-pre-commit.md), [09 — Diagnostyka scenariuszy](09-dowody-wykonania.md), [11 — Odzyskiwanie review po awarii](11-odzyskiwanie-review.md), [12 — Jawne ponawianie analizy](12-ponawianie-analizy.md), [13 — Walidacja raportu i trwały limit korekt](13-walidacja-i-korekta.md), [14 — Brak raportu i automatyczne przypomnienie](14-brak-raportu.md), [15 — Przygotowanie i odzyskiwanie snapshotu](15-przygotowanie-snapshotu.md), [16 — Weryfikacja narzędzi odczytu repozytorium](16-odczyty-snapshotu.md), [17 — Równoległe review i blokady procesów](17-rownoleglosc-i-blokady.md), [18 — Anulowanie i limity czasu review](18-anulowanie-i-limity.md), [19 — Walidacja proponowanych diffów](19-walidacja-diffow.md)

**[Historyjki ze specyfikacji](../spec.md)** — 39, 40

## Kryteria akceptacji

- [ ] `pnpm test` uruchamia przez `node:test` 11 dotychczasowych przypadków wejścia PR-a i 35 scenariuszy z ticketów 07 i 11–19. Zestaw bazowy obejmuje 22 przypadki `review:`, 7 `snapshot:` i 6 `patch:`. Dodatkowe testy są dozwolone.
- [ ] Hook pre-commit i CI uruchamiają pełne `pnpm check`. Każdy test wykonuje się raz w ramach jednego sprawdzenia. CI zapewnia wymagane narzędzia systemowe, w tym Git i ripgrep.
- [ ] Po instalacji z pliku blokady cały zestaw działa od pustego katalogu danych bez realnych tokenów, płatnych analiz ani zewnętrznych usług. Kolejne uruchomienie nie korzysta z pozostałości poprzedniego.
- [ ] CI automatycznie porównuje nazwy wykonanych scenariuszy z zestawem bazowym ze specyfikacji. Brak, pominięcie lub powtórzenie obowiązkowego przypadku, błąd testu i nieoczekiwane przerwanie procesu oznaczają porażkę. Sama liczba testów i kod wyjścia nie wystarczają.
- [ ] Przy porażce CI zachowuje bezpieczną diagnostykę z nazwą przypadku i poleceniem odtworzenia. Przy awariach wymagających potwierdzenia momentu przerwania dołącza istotne zdarzenia.
- [ ] Podczas integracji sprawdzono powiązania między obszarami, zwłaszcza wznawianie po awarii i zachowanie limitu korekt.

## Dowód wykonania

Zachować nazwy wykonanych scenariuszy i czas pełnego `pnpm check` na świeżym checkoutcie oraz w CI. W odizolowanej kopii wykazać, że CI wykrywa pominięty scenariusz i niespełnione oczekiwanie. Pomiary posłużą do późniejszej oceny kosztu pre-commit.
