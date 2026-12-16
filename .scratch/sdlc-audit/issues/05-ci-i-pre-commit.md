# 05: Automatyczna weryfikacja w CI i pre-commit

Status: ready-for-agent

**Etap 1** — Statyczne zabezpieczenia jakości

**What to build:** Ta sama komenda sprawdza zmiany lokalnie przed commitem i w GitHub Actions przy zmianie PR-a.

**Blocked by:** [04 — Wspólne polecenie sprawdzania projektu](04-wspolne-sprawdzenie.md)

**[Historyjki ze specyfikacji](../spec.md)** — 7, 8

## Kryteria akceptacji

- [ ] CI pobiera wersje Node i pnpm zadeklarowane przez projekt, instaluje zależności zgodnie z zamrożonym plikiem blokady i uruchamia `pnpm check`.
- [ ] Projekt dostarcza odtwarzalny sposób aktywacji wersjonowanego hooka pre-commit na świeżym checkoutcie. Nie nadpisuje po cichu lokalnych hooków użytkownika.
- [ ] Lokalny hook i CI przekazują niezerowy wynik sprawdzenia. Pominięcie hooka nie pomija CI.
- [ ] Kolejne kontrole dodane do wspólnej komendy obowiązują w obu miejscach bez powielania listy kroków.

## Dowód wykonania

Zapis instalacji i uruchomienia hooka w czystej kopii oraz wynik GitHub Actions dla PR-a. Bez dostępu do uruchomionego CI oznaczyć ten dowód jako oczekujący.
