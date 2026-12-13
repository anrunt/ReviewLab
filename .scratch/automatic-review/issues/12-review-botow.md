# 12: Włączanie review PR-ów autorstwa botów

Status: ready-for-agent

**What to build:** Administrator może zdecydować w panelu, czy nowe PR-y otwierane przez boty, w tym Dependabota, mają podlegać tym samym zasadom review co PR-y ludzi.

**Blocked by:** [11 — Przyjęcie webhooka i pierwszy komentarz bota](11-webhook-i-komentarz.md)

**Historyjki ze specyfikacji** — 17

## Kryteria akceptacji

- [ ] Ustawienie jest domyślnie wyłączone i zachowuje wartość po restarcie. Zmienić je może tylko zalogowany administrator.
- [ ] O kwalifikacji decyduje typ konta autora PR-a oznaczony przez GitHuba jako `Bot`. Autor commita i osoba zmieniająca gotowość nie wpływają na tę decyzję.
- [ ] Wyłączona opcja pomija PR bota bez zlecenia i komentarza. Po włączeniu nowy PR bota przechodzi zwykłe kontrole, w tym repozytorium, forka i gotowości.
- [ ] Zmiana ustawienia nie powoduje tworzenia zleceń dla wcześniej pominiętych PR-ów.
