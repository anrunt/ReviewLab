# 28: Automatyczne planowanie realizacji funkcjonalności

Status: ready-for-agent

**Etap 6** — Skill full-throttle

**What to build:** Projektowy skill `full-throttle` przygotowuje plan wykonania wybranego zbioru ticketów. Przed akceptacją można ocenić zakres, kolejność i dowody bez zmian w repozytorium.

**Blocked by:** [25 — Obliczanie dostępnych i zablokowanych zadań](25-gotowosc-zadan.md), [26 — Walidacja lokalnego trackera](26-walidacja-trackera.md)

**[Historyjki ze specyfikacji](../spec.md)** — 54, 55, 56

## Kryteria akceptacji

- [ ] Skill jest wykrywalny w repozytorium. Sprawdzono rzeczywistą składnię wywołania w obsługiwanym kliencie, w tym dostępność skrótu `/full-throttle` lub `$full-throttle`.
- [ ] Agent odczytuje specyfikację, waliduje tracker i pobiera gotowość oraz blokady przez CLI. Zawęża zakres według wskazanej funkcjonalności, etapu lub ticketów. Nie włącza zależności spoza zakresu bez decyzji użytkownika.
- [ ] Plan opisuje konkretne planowane zmiany i ich cel, spodziewane konflikty plików lub API, przydział odpowiedzialności, kryteria akceptacji i dowód dla każdego zadania.
- [ ] Jedno zatwierdzenie planu obejmuje jasno nazwane działania. Pisanie testów i commity wymagają wyraźnego zlecenia zgodnie z zasadami projektu. Wcześniej udzielonych uprawnień nie trzeba potwierdzać ponownie.
- [ ] Przy braku zatwierdzenia agent kończy na planie. Przy błędnym trackerze pokazuje przyczynę i nie rozpoczyna zmian.

## Dowód wykonania

Transkrypt wywołania przez nowego agenta dla ograniczonego zakresu. Plan wykrywa wspólny interfejs dwóch niezależnych ticketów, a stan plików i statusy pozostają bez zmian.
