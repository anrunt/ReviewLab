# 21: Wybór języka raportów i komentarzy

Status: ready-for-agent

**What to build:** Administrator wybiera angielski lub polski dla całej instancji. Autorzy PR-ów otrzymują raporty i komunikaty bota w wybranym języku.

**Blocked by:** [19 — Prezentacja problemów i propozycji naprawy](19-prezentacja-problemow.md)

**Historyjki ze specyfikacji** — 38

## Kryteria akceptacji

- [ ] Panel pozostaje anglojęzyczny. Domyślne ustawienie dla serwera to angielski, a wybór administratora przetrwa restart.
- [ ] Wybrany język obejmuje instrukcję dla modelu, komentarze o stanie, opisy błędów, wynik i etykiety generowane przez bota, w tym odnośnik do raportu, gdy jest dostępny.
- [ ] Przy przygotowaniu wejścia review utrwalany jest użyty prompt wraz z instrukcją językową. Zmiana języka nie zmienia rozpoczętej oceny, jej wznowienia ani ponownej publikacji zapisanego wyniku.
- [ ] Nowe review po zmianie ustawienia korzysta z nowego języka. Zmiana nie tłumaczy ponownie opublikowanych raportów ani fragmentów kodu.
