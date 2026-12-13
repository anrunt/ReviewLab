# 23: Odzyskiwanie zleceń po restarcie serwera

Status: ready-for-agent

**What to build:** Po ponownym otwarciu tego samego wolumenu serwer kończy przyjętą pracę według ADR-0005. Administrator nie musi ponownie otwierać PR-ów.

**Blocked by:** [03 — Odczyt zapisanego raportu po przerwaniu rozmowy](03-odzyskanie-raportu.md), [22 — Odzyskanie lub odtworzenie komentarza bota](22-odzyskanie-komentarza.md)

**Historyjki ze specyfikacji** — 4, 22, 26, 28, 43, 44, 45

## Kryteria akceptacji

- [ ] `waiting_for_ready` pozostaje wstrzymane. Dla `queued` serwer weryfikuje potwierdzenie pierwszego komentarza, rozpoznaje przyjęty wcześniej wpis i przywraca kolejność uprawnionych zleceń.
- [ ] Dla `running` serwer rozpoznaje przerwę między rezerwacją a utworzeniem rozmowy. Kontynuuje właściwe zlecenie, nie uruchamia równocześnie dwóch wykonań tego samego review i respektuje aktywny limit.
- [ ] Zapisany zwalidowany raport ma pierwszeństwo przed stanem rozmowy. Gdy raportu brakuje, serwer kontynuuje tylko przerwaną pracę, z zapisanymi SHA, promptem i liczbą wykorzystanych prób korekty, jeśli je utrwalono.
- [ ] `publishing` kończy publikację z zapisanego raportu bez wywołania modelu. Po utracie potwierdzenia nie pojawia się drugi komentarz.
- [ ] `completed`, `failed` i `skipped` pozostają bez zmian. Restart nie tworzy zleceń dla niedostarczonych webhooków i nie ponawia końcowych błędów analizy.
