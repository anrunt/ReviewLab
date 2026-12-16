# 08: CLI do uruchamiania scenariuszy

Status: ready-for-agent

**Etap 2** — Wspólna infrastruktura pnpm verify

**What to build:** Programista uruchamia `pnpm verify` z katalogu głównego bez znajomości wewnętrznego układu testów.

**Blocked by:** [07 — Deterministyczne wykonanie pełnego review](07-pelne-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 12, 13

## Kryteria akceptacji

- [ ] `pnpm verify --list` wyświetla unikalne nazwy, grupy, opis zachowania i sposób wywołania. Lista i wykonanie korzystają z tych samych definicji.
- [ ] `pnpm verify review:success` wykonuje dokładnie wskazany przypadek. `pnpm verify review` wybiera wyłącznie grupę `review`, a `pnpm verify --all` wszystkie dostępne przypadki dokładnie raz.
- [ ] Nieistniejący selektor, duplikat nazwy, pusty wybór i błąd scenariusza kończą komendę niezerowym kodem z diagnozą.
- [ ] CLI deleguje wykonanie do `node:test` i przekazuje wynik procesu. Nie powiela logiki scenariuszy.

## Dowód wykonania

Z czystego checkoutu zachować wynik listowania, identyfikatory rzeczywiście uruchomione dla trzech selektorów i odrzucenie literówki bez uruchomienia innych przypadków.
