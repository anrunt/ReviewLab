# 22: Odzyskanie lub odtworzenie komentarza bota

Status: ready-for-agent

**What to build:** Po utracie odpowiedzi GitHuba bot odnajduje własny wpis. Jeżeli komentarz został usunięty, przy następnej aktualizacji bot odtwarza go z bieżącą treścią.

**Blocked by:** [14 — Publikacja wyniku review w komentarzu na GitHubie](14-publikacja-wyniku.md)

**Historyjki ze specyfikacji** — 22, 45, 46

## Kryteria akceptacji

- [ ] Po niejednoznacznym wyniku zapisu serwer sprawdza komentarze właściwego PR-a przed ponowieniem utworzenia. Weryfikuje ukryty znacznik zlecenia i tożsamość bota tej instalacji.
- [ ] Skopiowanie znacznika przez obcego autora nie odblokowuje analizy i nie prowadzi do edycji jego wpisu. Odnalezienie własnego komentarza pozwala zapisać jego identyfikator bez duplikatu.
- [ ] Przy aktualizacji serwer potwierdza dostęp do PR-a i rzeczywisty brak komentarza. Samo HTTP 404 ani przejściowy błąd odczytu nie wystarczają do utworzenia nowego wpisu.
- [ ] Po potwierdzonym usunięciu bot tworzy zastępczy komentarz z aktualną treścią i zachowuje nowy identyfikator. Operacja na gotowym raporcie nie uruchamia modelu.
