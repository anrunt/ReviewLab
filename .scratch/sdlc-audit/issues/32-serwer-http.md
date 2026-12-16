# 32: Weryfikacja automatycznego review przez HTTP

Status: needs-triage

**Etap 7** — Przyszłe rozszerzenia

**What to build:** Po udostępnieniu funkcji serwera weryfikacja obejmuje drogę od wejścia HTTP do trwałego zlecenia i aktualizacji komentarza na kontrolowanym GitHubie.

**Blocked by:** [20 — Integracja scenariuszy z CI](20-verify-w-ci.md)

**Warunek podjęcia** — Dostępne są odpowiednie funkcje HTTP, trwała kolejka, publikacja oraz sesje administratora. Do czasu ponownej oceny zadanie pozostaje poza zakresem automatycznej realizacji.

**[Historyjki ze specyfikacji](../spec.md)** — 63, 64, 65

## Kryteria akceptacji

- [ ] Powtórne dostarczenie webhooka, restart serwera i zajęcie dostępnych miejsc sprawdzają trwałość, brak podwójnego wykonania i limit równoległości zgodnie z przyjętymi regułami kolejki.
- [ ] Przebieg rozróżnia problem z pierwszym komentarzem od błędu publikacji gotowego raportu. Utrata odpowiedzi po zapisie komentarza nie powoduje ponownej analizy ani niepotrzebnego duplikatu.
- [ ] Wygasła sesja administratora nie pozwala wykonać chronionej operacji. Dowód nie zawiera danych sesji.
- [ ] Wynik wiąże żądania HTTP ze zleceniem, identyfikatorem review, liczbą analiz i stanem komentarza. Nie publikuje na prawdziwym GitHubie.

## Dowód wykonania

Chronologia żądań, restartu, stanów trwałej kolejki oraz komentarza przed ponowieniem i po nim, z licznikami analiz.
