# 22: Zakończenie analizy po zapisaniu raportu

Status: ready-for-agent

**Etap 4** — Stan i zakończenie review

**What to build:** Skuteczne samodzielne wywołanie `submit_review_report` kończy generowanie przez wbudowane `control.terminate` w pi-durable. Zapisany raport pozostaje źródłem wyniku.

**Blocked by:** [11 — Odzyskiwanie review po awarii](11-odzyskiwanie-review.md), [13 — Walidacja raportu i trwały limit korekt](13-walidacja-i-korekta.md), [14 — Brak raportu i automatyczne przypomnienie](14-brak-raportu.md)

**[Historyjki ze specyfikacji](../spec.md)** — 43, 44

## Kryteria akceptacji

- [ ] Zakończenie jest sygnalizowane dopiero po przejściu walidacji i trwałym zapisie. W rundzie zawierającej tylko skuteczne wysłanie raportu nie ma kolejnego żądania do modelu.
- [ ] Prompt nie nakazuje dodatkowej wiadomości potwierdzającej. Nadal wymaga kompletnego raportu przez narzędzie.
- [ ] W rundzie mieszanej obowiązuje reguła biblioteki wymagająca zakończenia przez wszystkie wywołania. Wynik jednego narzędzia nie ukrywa pozostałych.
- [ ] Odrzucenie, błąd techniczny i brak raportu nie dają sukcesu. Korekta i przypomnienie działają jak wcześniej.
- [ ] Awaria między zapisem a zakończeniem rozmowy nadal pozwala odczytać identyczny wynik bez ponowienia analizy.

## Dowód wykonania

Porównanie liczby żądań przed zmianą i po niej dla tej samej sekwencji odpowiedzi, ślad rundy mieszanej oraz wyniki powiązanych scenariuszy awarii i korekty.
