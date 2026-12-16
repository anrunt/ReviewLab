# 09: Dowody wykonania i raportowanie błędów

Status: ready-for-agent

**Etap 2** — Wspólna infrastruktura pnpm verify

**What to build:** Po wykonaniu scenariusza człowiek dostaje krótkie podsumowanie, a agent może odczytać ten sam wynik w stabilnym formacie JSON.

**Blocked by:** [08 — CLI do uruchamiania scenariuszy](08-cli-verify.md)

**[Historyjki ze specyfikacji](../spec.md)** — 14, 15, 16

## Kryteria akceptacji

- [ ] Dla każdego przypadku wynik zawiera nazwę, status, czas, oczekiwanie, obserwację, uporządkowane zdarzenia, liczbę wywołań modelu i GitHuba oraz polecenie odtworzenia.
- [ ] `--json` zwraca poprawny dokument na standardowym wyjściu także przy porażce. Kod wyjścia odpowiada wynikowi, a logi pomocnicze nie uszkadzają JSON.
- [ ] Wynik nie zawiera poświadczeń, surowych nagłówków, prywatnego kodu ani pełnej historii rozmowy. Sprawdzono to z rozpoznawalną sztuczną wartością.
- [ ] Na podstawie zdarzeń można opisać moment przerwania i drogę wznowienia. Diagram tworzy się wyłącznie na potrzeby wyjaśnienia konkretnego przebiegu lub błędu.

## Dowód wykonania

Para wyników tekstowych i JSON dla sukcesu oraz celowo niespełnionego oczekiwania. Załączony przykład pozwala powtórzyć dokładnie ten przypadek.
