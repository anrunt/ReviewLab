# 31: Property-based testing cyklu życia review

Status: needs-triage

**Etap 7** — Przyszłe rozszerzenia

**What to build:** Po uzasadnieniu dodatkowego kosztu `fast-check` generuje sekwencje działań i upraszcza przypadek łamiący uzgodnione właściwości do krótkiej reprodukcji.

**Blocked by:** [20 — Integracja scenariuszy z CI](20-verify-w-ci.md), [21 — Reprezentowanie poprawnych stanów review w TypeScript](21-typy-stanu-review.md)

**Warunek podjęcia** — Wskazano ryzyko w sekwencjach przejść, którego nie pokrywają opłacalnie deterministyczne scenariusze. Do czasu ponownej oceny zadanie pozostaje poza zakresem automatycznej realizacji.

**[Historyjki ze specyfikacji](../spec.md)** — 62

## Kryteria akceptacji

- [ ] Zakres ogranicza się do cyklu życia review, w tym odrzucenia raportu, anulowania, awarii, wznowienia i jawnego ponowienia.
- [ ] Po każdym kroku sprawdzane są trwałość gotowego raportu, limit jednej korekty, zgodność wejścia i zakaz nieuprawnionego ponowienia analizy.
- [ ] Porażkę da się powtórzyć dzięki zapisaniu ziarna generatora, ścieżki odtworzenia i uproszczonej sekwencji. Koszt przebiegu jest ograniczony.
- [ ] Przypadek ujawniający realny błąd można utrwalić jako deterministyczny scenariusz regresji.

## Dowód wykonania

Przykład kontrolowanego złamania właściwości i powtórzenia go z uproszczonej sekwencji wraz z czasem przebiegu.
