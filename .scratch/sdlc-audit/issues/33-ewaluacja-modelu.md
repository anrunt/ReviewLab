# 33: Ewaluacja jakości raportów rzeczywistego modelu

Status: needs-triage

**Etap 7** — Przyszłe rozszerzenia

**What to build:** Po ukończeniu dashboardu osobna ewaluacja uruchamia rzeczywisty model na zestawie referencyjnych PR-ów i porównuje problemy z wcześniej ustaloną oceną.

**Blocked by:** None

**Warunek podjęcia** — Ukończono dashboard użytkownika i ustalono budżet przebiegów z rzeczywistym modelem. Do czasu ponownej oceny zadanie pozostaje poza zakresem automatycznej realizacji.

**[Historyjki ze specyfikacji](../spec.md)** — 66, 67

## Kryteria akceptacji

- [ ] Zestaw zawiera celowy błąd, poprawne lecz podejrzane zachowanie, PR bez problemów, ograniczone dane i błąd wymagający analizy kilku plików.
- [ ] Przed przebiegiem ustalono oczekiwane problemy i reguły dopasowania, w tym duplikaty oraz przypadki bez podstaw do oceny.
- [ ] Wynik pokazuje trafne zgłoszenia, fałszywe alarmy, pominięcia, precision, recall, koszt i czas. Brak mianownika jest jawnie oznaczony.
- [ ] Każdy wynik identyfikuje wersję wejścia, model i prompt. Uruchomienie wymaga osobnego świadomego wyboru i nie jest częścią domyślnego `pnpm check`.

## Dowód wykonania

Raport dla zestawu referencyjnego z przykładami dopasowań, rozbieżnościami i kosztem. Można zestawić dwa przebiegi na tych samych danych.
