---
status: accepted
---

# Trwała kolejka automatycznych review w jednym procesie serwera

Serwer zapisuje zlecenia w SQLite, zanim potwierdzi przyjęcie webhooka. Po zapisie sam wywołuje funkcję przydzielającą wolne miejsca najstarszym oczekującym zleceniom. Ten sam proces przyjmuje zlecenia i uruchamia review, więc wystarczą bezpośrednie wywołania po zmianach oraz sprawdzenie kolejki przy starcie serwera. Dodanie drugiego procesu przyjmującego zlecenia wymagałoby koordynacji między procesami.

Zlecenie obejmuje także oczekiwanie przed utworzeniem rozmowy i publikację po zapisaniu raportu. Dlatego jego stan należy do serwera. Osobna baza pi-durable dla każdego review nadal przechowuje przebieg analizy zgodnie z [ADR-0001](0001-resumable-review.md).

## Odzyskiwanie pracy serwera

Jawne wznowienie z ADR-0001 pozostaje zachowaniem CLI. Po restarcie serwer automatycznie podejmuje oczekujące zlecenia, sprawdza przerwane wykonania i kontynuuje niedokończone publikacje. Restart nie otwiera ponownie zleceń zakończonych sukcesem lub błędem.

Serwer rozróżnia błąd publikacji pierwszego komentarza i błąd publikacji gotowego raportu. W pierwszym przypadku ręczne ponowienie przez administratora może odblokować pierwszą analizę, ponieważ wymaga ona potwierdzonego komentarza. W drugim przypadku serwer ponawia wyłącznie wysyłkę zapisanego wyniku.

Przy odzyskiwaniu trwającego review pierwszeństwo ma trwale zapisany, zwalidowany raport. Nawet gdy rozmowa nie zdążyła zakończyć się poprawnie, gotowy raport wystarcza do publikacji. Jeśli raportu brakuje, serwer sprawdza, czy pracę można kontynuować, czy zapisany stan oznacza końcowy błąd. Sam restart nie daje kolejnej próby korekty raportu ani kolejnego żądania modelu po końcowym błędzie.
