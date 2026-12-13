# 24: Automatyczne ponawianie publikacji po awarii GitHuba

Status: ready-for-agent

**What to build:** Przejściowa awaria GitHuba nie pozbawia autora pierwszego komentarza ani gotowego wyniku. Serwer ponawia właściwy zapis przez maksymalnie dobę, bez blokowania miejsc na analizy.

**Blocked by:** [18 — Zatrzymanie pracy po cofnięciu dostępu do repozytorium](18-cofniecie-dostepu.md), [23 — Odzyskiwanie zleceń po restarcie serwera](23-restart-serwera.md)

**Historyjki ze specyfikacji** — 22, 32, 43, 45, 47

## Kryteria akceptacji

- [ ] Pierwszy komentarz w `queued` i gotowy raport w `publishing` mają osobne okna 24 godzin od pierwszego błędu danego etapu. Próby przypadają po 1, 5, 15, 30, 60, 90 i 120 minutach od tego błędu, następnie co 2 godziny do końca okna.
- [ ] Serwer zachowuje w SQLite etap, postęp, czas pierwszego błędu i termin kolejnej próby. Jeden zegar wybudza scheduler na najbliższy termin. Po restarcie nie ma serii wywołań za wszystkie pominięte terminy.
- [ ] Przed ponowieniem pierwszego komentarza serwer weryfikuje dostęp, stan PR-a i wynik poprzedniego zapisu. Draft wraca do oczekiwania, a zamknięcie, scalenie lub utrata dostępu zatrzymują ponowienia z właściwą przyczyną.
- [ ] Gotowy raport jest ponawiany bez kolejnej analizy. Przed zapisem serwer uwzględnia cofnięcie dostępu i wcześniejsze niejednoznaczne odpowiedzi GitHuba.
- [ ] Podczas awarii całej instalacji jedna zaległa publikacja sprawdza dostępność zapisu. Po sukcesie pozostałe ruszają kolejno. Błąd jednego PR-a nie wstrzymuje innych.
- [ ] Serwer respektuje terminy narzucone przez GitHuba, a biblioteka nie dubluje prób zapisu. Błąd trwały lub wyczerpanie prób daje `failed` z etapem błędu i zachowanym raportem, jeśli powstał.
