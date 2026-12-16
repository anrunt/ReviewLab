# 09: Diagnostyka scenariuszy

Status: ready-for-agent

**Etap 2** — Scenariusze w node:test i skill $verify

**What to build:** Na przykładzie `review:success` pokazać, jak z wyniku `node:test` rozpoznać niespełnione oczekiwanie i odtworzyć problem.

**Blocked by:** [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 14, 15, 16

## Kryteria akceptacji

- [ ] Wykorzystujemy standardowy wynik `node:test` i komunikaty asercji. Przy porażce można ustalić nazwę przypadku, oczekiwanie i obserwację oraz podać polecenie odtworzenia.
- [ ] Scenariusz pokazuje liczniki lub kolejność zdarzeń tylko wtedy, gdy są potrzebne do potwierdzenia zachowania, np. braku dodatkowego wywołania modelu po ponownym otwarciu review.
- [ ] Wynik nie zawiera poświadczeń, surowych nagłówków, prywatnego kodu ani pełnej historii rozmowy. Sprawdzono to z rozpoznawalną sztuczną wartością.
- [ ] Nie wymagamy własnego formatu JSON, osobnego programu raportującego ani pełnej historii każdego poprawnego przebiegu.

## Dowód wykonania

Zachować standardowy wynik sukcesu i kontrolowanej porażki `review:success` wraz z komendą odtworzenia. Niespełnione oczekiwanie daje niezerowy kod wyjścia.
