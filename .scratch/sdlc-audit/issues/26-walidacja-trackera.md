# 26: Walidacja lokalnego trackera

Status: ready-for-agent

**Etap 5** — CLI lokalnego trackera

**What to build:** `pnpm tracker validate` zgłasza niespójne dane zwykłych projektów w formie pozwalającej bezpośrednio odnaleźć i poprawić źródło błędu.

**Blocked by:** [04 — Wspólne polecenie sprawdzania projektu](04-wspolne-sprawdzenie.md), [25 — Obliczanie dostępnych i zablokowanych zadań](25-gotowosc-zadan.md)

**[Historyjki ze specyfikacji](../spec.md)** — 51, 52

## Kryteria akceptacji

- [ ] Wykrywane są zduplikowane numery w jednej funkcjonalności, rozbieżność numeru z nagłówkiem, brak lub nieznany status, zależność od siebie i cykl pośredni.
- [ ] Brak celu, uszkodzony odnośnik, niejednoznaczny identyfikator lub sprzeczność numeru z celem zależności dają błąd z identyfikatorem źródła. Diagnostyka cyklu wskazuje całą pętlę.
- [ ] Akceptowane są istniejące statusy triage, `done`, deklaracja braku blokad, wielokrotne zależności i powtórzenie numeru między funkcjonalnościami. Projekty `/wayfinder` nie podlegają temu schematowi.
- [ ] Komenda zwraca diagnostykę tekstową lub `--json` i niezerowy kod przy błędzie. Jest włączona do `pnpm check` i CI, bez wyjątków dla zastanych naruszeń.
- [ ] Walidacja nie naprawia ani nie zapisuje plików. Przykłady wadliwych danych pozostają odizolowane od właściwego trackera.

## Dowód wykonania

Wynik dla rzeczywistego trackera, zestaw kontrolowanych błędów i przykład odrzucenia cyklu przez `pnpm check` na odizolowanej kopii.
