# 24: Automatyczne wykrywanie funkcjonalności i odczyt issues

Status: done

**Etap 5** — CLI lokalnego trackera

**What to build:** `pnpm tracker list` wykrywa funkcjonalności w lokalnym trackerze. `pnpm tracker show <feature> <NN>` pokazuje pojedyncze zadanie, np. `pnpm tracker show sdlc-audit 08`.

**Blocked by:** None (can start immediately)

**[Historyjki ze specyfikacji](../spec.md)** — 47, 48

## Kryteria akceptacji

- [x] Wykrywanie korzysta z konwencji katalogu funkcjonalności ze specyfikacją i numerowanymi plikami issues. Dodanie innej funkcjonalności nie wymaga zmiany programu ani rejestru.
- [x] Identyfikator składa się z funkcjonalności i lokalnego numeru. `list [feature]` i `show` udostępniają nazwę, numer, tytuł, status i zależności, a `show` również treść zadania i odnośnik do specyfikacji. Etap jest opcjonalny.
- [x] Obie komendy obsługują `--json`, mają przewidywalną kolejność i sygnalizują brak lub niejednoznaczność wyboru. Nazwa spoza wykrytych funkcjonalności nie pozwala odczytać dowolnego pliku.
- [x] CLI tylko czyta Markdown. Rozpoznaje odrębny układ `/wayfinder` i nie zalicza jego zadań do zwykłych issues.

## Dowód wykonania

Wyniki listowania rzeczywistych projektów oraz odczytu tego samego numeru z dwóch syntetycznych funkcjonalności. Porównanie zawartości trackera przed i po operacjach.

## Comments

Zaimplementowano warstwę odczytu trackera w `tools/tracker/reader.ts` oraz entrypoint CLI w `tools/tracker.ts` ze skryptem `pnpm tracker` w `package.json`.

Decyzja dot. nazwy polecenia (zatwierdzona przez użytkownika): w `pnpm@12.10.1` polecenie `pnpm issues` jest wbudowanym aliasem dla `pnpm bugs` (odpytuje rejestr npm zamiast uruchamiać skrypt z `package.json`), więc skrypt i referencje w specyfikacji oraz ticketach 24–27 zmieniono na `pnpm tracker`.

Dowód wykonania:
- **Rzeczywisty tracker (`.scratch/`)**:
  - `pnpm tracker list` i `pnpm tracker list --json` wykryły `automatic-review` (26 issues, bez etapu) i `sdlc-audit` (34 issues, z opcjonalnym polem `stage`), w deterministycznej kolejności, `wayfinderProjects: []`.
  - `pnpm tracker show sdlc-audit 08` i `pnpm tracker show automatic-review 08 --json` zwróciły odrębne zadania (wraz z `specPath`, `filePath`, zależnościami i pełną treścią Markdown).
  - Próby błędnego wyboru i odczytu spoza trackera (`list ../package.json`, `show ../package.json 01`, `show sdlc-audit ../spec.md`, `show sdlc-audit 99`, `show 08`) zakończyły się kodem wyjścia `1` i czytelnym komunikatem na `stderr`.
  - Porównanie zawartości `.scratch/` przed i po operacjach (SHA-256 drzewa plików): `76122facef357b559bee466c547b46845e7a64e3b91d10373d50ec19ef1d4357` przed i po (brak modyfikacji).
- **Syntetyczny tracker (odizolowany katalog tymczasowy)**:
  - Dwie funkcjonalności `alpha` (bez etapu) i `beta` (`Etap 1 — Podstawy`) z tym samym numerem `01`: `show alpha 01 --json` i `show beta 01 --json` zwróciły poprawne, rozróżnione rekordy.
  - Dynamiczne dodanie trzeciej funkcjonalności `gamma` zostało wykryte bez zmian w kodzie (`[ 'alpha', 'beta', 'gamma' ]`).
  - Projekt `/wayfinder` (`explore-cache` z `map.md` i `issues/01-probe.md`) trafił wyłącznie do `wayfinderProjects`, został wykluczony ze zwykłych funkcjonalności, a `list explore-cache` i `show explore-cache 01` zwróciły kod wyjścia `1`.
  - Zduplikowany numer (`02-first.md`, `02-second.md` w `beta`): `show beta 02` zwrócił kod wyjścia `1` i komunikat niejednoznaczności z oboma plikami.
  - Symlink `linked-outside` i ścieżki `../outside`, `../spec.md` zostały odrzucone kodem wyjścia `1`.
  - Porównanie zawartości syntetycznego `.scratch/` przed i po operacjach (SHA-256): `b34f5f42f5088ad957d98012e725de81e58655ad145659a05be8f38c11c6662f` przed i po.
- **`pnpm check`**: pełna weryfikacja (`oxlint`, `tsc --noEmit`, `pnpm test`) przeszła bez błędów.
