# 03: Odczyt zapisanego raportu po przerwaniu rozmowy

Status: done

**What to build:** Po awarii między zapisem zwalidowanego raportu a zakończeniem rozmowy programista odzyskuje ten sam wynik przez wznowienie review. Reguła obowiązuje wszystkich użytkowników wspólnego silnika.

**Blocked by:** [02 — Wydzielenie wspólnego silnika review](02-wspolny-silnik.md)

**Historyjki ze specyfikacji** — 44, 50

## Kryteria akceptacji

- [x] Przy wznowieniu zapisany, zwalidowany raport ma pierwszeństwo, nawet jeśli rozmowa pi-durable nie osiągnęła stanu końcowego.
- [x] Odczyt nie wysyła żądania do modelu, nie odtwarza snapshotu i nie zużywa próby korekty.
- [x] Ponowne wznowienie po błędzie sprzątania pozwala dokończyć usuwanie snapshotu bez utraty raportu, rozmowy i wejścia.
- [x] Bez zapisanego raportu silnik zachowuje rozróżnienie między przerwaną pracą a końcowym błędem. Samo otrzymanie odpowiedzi modelu nie wystarcza do uznania review za ukończone.

## Comments

Zamknięte po potwierdzeniu implementacji przez użytkownika. Od zmiany `7736ec9` wznowienie zwraca zapisany raport i ponawia sprzątanie snapshotu bez wznawiania analizy.

Zmiana `7736ec9` trafiła na `feature/automatic-review` w [PR #4](https://github.com/anrunt/ReviewLab/pull/4).
