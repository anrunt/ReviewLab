# 14: Publikacja wyniku review w komentarzu na GitHubie

Status: ready-for-agent

**What to build:** Autor PR-a widzi wynik analizy w miejscu początkowego komentarza. Publikacja korzysta z zapisanego raportu i nie wywołuje ponownie silnika analizy.

**Blocked by:** [13 — Automatyczne wykonywanie oczekujących review](13-automatyczne-wykonanie.md)

**Historyjki ze specyfikacji** — 29, 33, 36, 37, 42

## Kryteria akceptacji

- [ ] Bot aktualizuje właściwy komentarz w imieniu instalacji, podaje SHA i podstawowy opis problemów lub informację o braku znalezionych problemów w ocenionym zakresie.
- [ ] Raport częściowy wyraźnie ogranicza wnioski do przeanalizowanych zmian. Końcowy błąd analizy skutkuje `failed` i, gdy GitHub jest dostępny, bezpiecznym komunikatem z kategorią błędu i dostępnym identyfikatorem review.
- [ ] Komentarz nie ujawnia danych logowania, surowych błędów dostawcy ani lokalnych ścieżek serwera.
- [ ] Serwer oznacza zlecenie jako `completed` dopiero po potwierdzeniu zapisu przez GitHuba. Przy błędzie publikacji zachowuje raport i odróżnia ten etap od błędu analizy.
- [ ] Przejściowy brak odpowiedzi GitHuba nie blokuje kolejnej analizy. Ponowne przekazanie zapisanego wyniku do publikacji nie tworzy nowego review.
