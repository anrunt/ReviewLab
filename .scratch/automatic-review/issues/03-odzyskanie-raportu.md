# 03: Odczyt zapisanego raportu po przerwaniu rozmowy

Status: ready-for-agent

**What to build:** Po awarii między zapisem zwalidowanego raportu a zakończeniem rozmowy programista odzyskuje ten sam wynik przez wznowienie review. Reguła obowiązuje wszystkich użytkowników wspólnego silnika.

**Blocked by:** [02 — Wydzielenie wspólnego silnika review](02-wspolny-silnik.md)

**Historyjki ze specyfikacji** — 44, 50

## Kryteria akceptacji

- [ ] Przy wznowieniu zapisany, zwalidowany raport ma pierwszeństwo, nawet jeśli rozmowa pi-durable nie osiągnęła stanu końcowego.
- [ ] Odczyt nie wysyła żądania do modelu, nie odtwarza snapshotu i nie zużywa próby korekty.
- [ ] Ponowne wznowienie po błędzie sprzątania pozwala dokończyć usuwanie snapshotu bez utraty raportu, rozmowy i wejścia.
- [ ] Bez zapisanego raportu silnik zachowuje rozróżnienie między przerwaną pracą a końcowym błędem. Samo otrzymanie odpowiedzi modelu nie wystarcza do uznania review za ukończone.
