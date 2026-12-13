# 20: Pełny raport w panelu i skrót długiego komentarza

Status: ready-for-agent

**What to build:** Każdy komentarz z wynikiem prowadzi do konkretnego raportu. Gdy pełna treść nie mieści się na GitHubie, autor widzi podsumowanie, a administrator może odczytać wszystkie szczegóły w panelu.

**Blocked by:** [19 — Prezentacja problemów i propozycji naprawy](19-prezentacja-problemow.md)

**Historyjki ze specyfikacji** — 6, 33, 37, 39, 40, 41

## Kryteria akceptacji

- [ ] Komentarz z wynikiem kończy się linkiem „View in Review Lab” także wtedy, gdy cały raport mieści się w komentarzu. Adres prowadzi do właściwego review również po restarcie.
- [ ] Decyzja o skróceniu uwzględnia gotowy Markdown, nagłówek, link i znacznik zlecenia. Wynik mieszczący się w limicie pozostaje kompletny.
- [ ] Po przekroczeniu limitu ten sam komentarz zawiera SHA, liczby problemów według wagi, ograniczenia zakresu i link. Bot nie dzieli raportu na części. Potwierdzenie publikacji skrótu wystarcza do zakończenia zlecenia.
- [ ] Tylko zalogowany administrator może odczytać stronę. Po zalogowaniu z linku wraca do wskazanego raportu. Sam dostęp do PR-a i znajomość adresu nie wystarczają.
- [ ] Strona pokazuje odnośnik do PR-a, oceniany commit, pełny raport, ograniczenia i propozycje naprawy. Nie udostępnia rozmowy z modelem ani sekretów.
