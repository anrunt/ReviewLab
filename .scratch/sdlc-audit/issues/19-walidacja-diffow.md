# 19: Walidacja proponowanych diffów

Status: ready-for-agent

**Etap 3** — Deterministyczna weryfikacja silnika

**What to build:** Na rzeczywistych plikach i z użyciem Git agent sprawdza poprawność propozycji naprawy w raporcie. Każdy przypadek zachowuje oryginalną zawartość snapshotu.

**Blocked by:** [08 — CLI do uruchamiania scenariuszy](08-cli-verify.md)

**[Historyjki ze specyfikacji](../spec.md)** — 37, 38

## Kryteria akceptacji

- [ ] `patch:valid` akceptuje poprawny diff dla wskazanego pliku, a `patch:invalid` odrzuca uszkodzony diff oraz zmianę z niedopasowanym kontekstem.
- [ ] `patch:line-limit` akceptuje 30 i odrzuca 31 dodanych i usuniętych linii łącznie. Linie kontekstu i nagłówki nie wchodzą do limitu.
- [ ] `patch:multiple-files` odrzuca zmianę kilku plików. `patch:wrong-file` odrzuca poprawny diff wskazujący inny plik niż problem.
- [ ] `patch:git-unavailable` odtwarza brak dostępu do Git w odizolowanym procesie. Powstaje błąd techniczny bez zużycia korekty raportu.

## Dowód wykonania

Wyniki sześciu przypadków wraz z rozróżnieniem obu granic limitu i porównaniem zawartości plików przed walidacją i po niej. Przepuszczenie 31 linii musi zostać wykryte.
