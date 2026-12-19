# 25: Obliczanie dostępnych i zablokowanych zadań

Status: ready-for-agent

**Etap 5** — CLI lokalnego trackera

**What to build:** `pnpm tracker ready [feature]` i `pnpm tracker blocked [feature]` pokazują, co agent może zaplanować i które zależności pozostają niespełnione.

**Blocked by:** [24 — Automatyczne wykrywanie funkcjonalności i odczyt issues](24-odczyt-trackera.md)

**[Historyjki ze specyfikacji](../spec.md)** — 49, 50

## Kryteria akceptacji

- [ ] Do `ready` trafia wyłącznie `ready-for-agent` ze wszystkimi bezpośrednimi zależnościami w stanie `done`. Status `done` jest używany w istniejącym trackerze jako potwierdzenie ukończenia.
- [ ] `blocked` pokazuje zadania przeznaczone dla agenta z niespełnionymi zależnościami oraz ich numery, tytuły i statusy. `wontfix` nie spełnia zależności.
- [ ] `needs-triage`, `needs-info`, `ready-for-human`, `wontfix` i `done` nie są pracą do pobrania. Etap nie dodaje domyślnej blokady.
- [ ] Wynik tekstowy i `--json` są zgodne. Po zmianie statusu w danych kontrolnych następne wywołanie przelicza gotowość. Nierozpoznana zależność nie może dać fałszywego `ready`.

## Dowód wykonania

W syntetycznym projekcie zadanie zależne od dwóch innych pojawia się w `ready` dopiero po ukończeniu obu. Zmiana statusu tego samego numeru w innej funkcjonalności nie zmienia wyniku.
