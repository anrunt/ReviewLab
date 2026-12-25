# 10: Instalacja GitHub App i wybór repozytoriów

Status: done

**What to build:** Właściciel instaluje aplikację na jednym koncie lub w jednej organizacji i zarządza zakresem automatycznych review w ustawieniach GitHuba.

**Blocked by:** [09 — Rejestracja prywatnej GitHub App przez manifest](09-github-app-manifest.md)

**Historyjki ze specyfikacji** — 12, 13, 15, 19

## Kryteria akceptacji

- [x] Panel prowadzi do instalacji zarejestrowanej aplikacji i rozpoznaje właściwego właściciela oraz instalację. Obca instalacja nie rozszerza zakresu instancji.
- [x] Po powrocie administrator widzi stan instalacji, rzeczywistą listę objętych nią repozytoriów i odnośnik do ustawień instalacji na GitHubie.
- [x] Dodanie i usunięcie repozytorium na GitHubie znajduje odzwierciedlenie w panelu. Serwer rozpoznaje początek bieżącego okresu włączenia dla każdego repozytorium również po restarcie.
- [x] Ponowne dodanie repozytorium ustanawia nowy okres włączenia. Sama zmiana listy repozytoriów nie zleca review istniejących PR-ów.

## Comments

`pnpm test github-app:` (4/4) i `pnpm test github-installation:` (5/5): manifest i powrót, konto osobiste i organizacja, podpis webhooka, obca instalacja, paginacja, awaria drugiej strony, zawieszenie i odinstalowanie. Sprawdzono okresy włączenia w SQLite po restarcie, powtórzeniu dostawy oraz szybkim usunięciu i ponownym dodaniu. Serwer odczytuje instalację i repozytoria, nie wyszukuje PR-ów ani pominiętych dostaw.

`pnpm check` (lint, typy, 79/79 testów) i `pnpm build:web` przeszły. W przeglądarce T3 z kontrolowanym API GitHuba sprawdzono linki instalacji i ustawień, powrót z obcym parametrem, odświeżanie listy, pusty wybór, zawieszenie, odinstalowanie, błąd i ponowienie. Układ sprawdzono przy szerokościach 320, 390, 768 i 1280 px. Bez instalacji na rzeczywistym koncie. Status dotyczy weryfikacji implementacji, nie scalenia PR-a.
