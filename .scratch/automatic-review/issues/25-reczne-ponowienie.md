# 25: Ręczne ponowienie publikacji z panelu

Status: ready-for-agent

**What to build:** Po usunięciu przyczyny trwałego błędu lub długiej awarii administrator wznawia właściwy etap w sekcji „Failed publications” bez tworzenia nowego zlecenia.

**Blocked by:** [24 — Automatyczne ponawianie publikacji po awarii GitHuba](24-ponowienia-publikacji.md)

**Historyjki ze specyfikacji** — 48, 49

## Kryteria akceptacji

- [ ] Tylko zalogowany administrator widzi nieudane publikacje z identyfikacją repozytorium i PR-a, bezpieczną przyczyną oraz akcją odpowiadającą etapowi awarii.
- [ ] „Retry initial comment” ponownie sprawdza uprawnienia, stan PR-a i ewentualny istniejący wpis. Dla gotowego PR-a wraca do `queued`. Dopiero potwierdzenie komentarza pozwala wykonać pierwszą analizę.
- [ ] „Retry publication” po potwierdzeniu dostępu przywraca `publishing` i wykorzystuje zapisany wynik. Nie wywołuje modelu ani nie odtwarza snapshotu.
- [ ] Ponowne kliknięcie nie dubluje komentarza ani analizy. Żadna akcja nie wznawia końcowego błędu analizy i nie przywraca pracy anulowanej po cofnięciu dostępu.
- [ ] Po skutecznym ponowieniu panel przestaje oferować akcję dla naprawionego etapu. Jeśli zapis ponownie zakończy się błędem końcowym, widoczna jest właściwa przyczyna.
