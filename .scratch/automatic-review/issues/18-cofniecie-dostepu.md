# 18: Zatrzymanie pracy po cofnięciu dostępu do repozytorium

Status: ready-for-agent

**What to build:** Właściciel może odłączyć repozytorium na GitHubie. Po wykryciu tej zmiany Review Lab przestaje dla niego analizować kod i publikować wyniki.

**Blocked by:** [14 — Publikacja wyniku review w komentarzu na GitHubie](14-publikacja-wyniku.md), [16 — Zamknięcie, scalenie i ponowne otwarcie PR-a](16-zamkniecie-i-powrot.md)

**Historyjki ze specyfikacji** — 18, 19, 25, 29

## Kryteria akceptacji

- [ ] Serwer zatrzymuje oczekujące zlecenia, aktywną analizę oraz publikację i jej ponowienia dla konkretnego repozytorium. Pozostałe repozytoria nadal działają.
- [ ] Zatrzymane zlecenia otrzymują `skipped` z przyczyną `access_revoked`. Ta przyczyna zastępuje również wcześniejsze `pr_closed`, więc ponowne otwarcie nie odblokuje pracy.
- [ ] Po zatrzymaniu analizy serwer zwalnia miejsce i usuwa snapshot anulowanego review. Zachowuje dotychczasowe raporty i rozmowy zgodnie z wyjątkiem w ADR-0001.
- [ ] Spóźniony wynik analizy ani próba publikacji nie przywracają anulowanego zlecenia. Restart lub ponowne przyznanie dostępu nie wznawia wcześniejszej pracy.
- [ ] Po ponownym dodaniu repozytorium kwalifikują się wyłącznie PR-y otwarte od tego momentu.
