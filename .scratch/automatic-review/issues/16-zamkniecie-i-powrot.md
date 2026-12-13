# 16: Zamknięcie, scalenie i ponowne otwarcie PR-a

Status: ready-for-agent

**What to build:** Autor nie czeka na analizę PR-a zamkniętego lub scalonego przed jej rozpoczęciem. Ponowne otwarcie może przywrócić wyłącznie niewykonane review pominięte z powodu zamknięcia.

**Blocked by:** [15 — Wstrzymywanie i wznawianie oczekiwania na gotowość PR-a](15-gotowosc-pr.md)

**Historyjki ze specyfikacji** — 24, 25, 26, 29

## Kryteria akceptacji

- [ ] Przed analizą zamknięcie lub scalenie skutkuje stanem `skipped` i właściwym `skipReason` równym `pr_closed` lub `pr_merged`. Bot aktualizuje istniejący komentarz, bez tworzenia nowego dla pominiętego PR-a.
- [ ] Serwer zachowuje minimalny wpis z identyfikatorami, przyczyną, powiązaniem z komentarzem i danymi rozpoznawania powtórzeń. Nie pobiera snapshotu ani nie rozpoczyna rozmowy.
- [ ] `reopened` przywraca tylko istniejące `pr_closed` z zachowanym dostępem. Gotowy PR wraca na koniec kolejki, a draft czeka na gotowość. Zlecenie i istniejący komentarz zachowują tożsamość.
- [ ] Ponowne otwarcie PR-a sprzed integracji, scalonego, po ukończonym review lub po końcowym błędzie nie inicjuje kolejnej analizy.
- [ ] Zamknięcie lub scalenie podczas analizy pozwala dokończyć pracę i przekazać wynik do publikacji dla ocenionego SHA, jeśli dostęp nadal obowiązuje.
