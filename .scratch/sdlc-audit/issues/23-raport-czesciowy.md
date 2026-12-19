# 23: Zachowanie ograniczeń raportu częściowego

Status: done

**Etap 4** — Stan i zakończenie review

**What to build:** Odbiorca otrzymuje te same informacje o brakach danych podczas pierwszego odczytu i po odzyskaniu wyniku. Najpierw potwierdzić istniejące zachowanie, a kod zmieniać tylko w razie wykazanej rozbieżności.

**Blocked by:** [11 — Odzyskiwanie review po awarii](11-odzyskiwanie-review.md)

**[Historyjki ze specyfikacji](../spec.md)** — 45, 46

## Kryteria akceptacji

- [x] Dla patchy brakujących, pustych i zawierających same białe znaki wynik zawiera `MISSING_PATCHES` z właściwymi nazwami i liczebnością. Dla pełnego wejścia ostrzeżenia nie ma.
- [x] Ostrzeżenie wynika z utrwalonego wejścia przy zwracaniu wyniku, także po usunięciu snapshotu, zmianie PR-a i wznowieniu bez modelu.
- [x] Pusty tekst `limitations` i pusta lista problemów pozostają dozwolone. Brak patcha nie dowodzi braku odczytu pliku. Treść ograniczeń podana przez model pozostaje zachowana.
- [x] Nie wprowadzono obowiązkowej deklaracji pokrycia plików ani dodatkowego żądania do modelu.

## Dowód wykonania

Zestawić raport i ostrzeżenia przed zamknięciem oraz po wznowieniu dla pełnego i częściowego wejścia. Wykazać brak dodatkowych wywołań modelu i GitHuba.

## Comments

Potwierdzono istniejące zachowanie na `feature/automatic-review` (`39a2ad4`) bez zmian w kodzie produkcyjnym.

Uwaga dotycząca surowego `git diff` (commit `9e1aed2`):
- `getPullRequestFiles` pobiera surowy `application/vnd.github.diff` i dzieli go przez `getFilePatches`, odrzucając pole `patch` z `pulls.listFiles`. Zmiany uprawnień (`old mode`/`new mode`), czyste `rename`/`copy` i puste pliki dodane/usunięte otrzymują pełną sekcję `diff --git ...` i nie wywołują `MISSING_PATCHES`.
- Dla nowych review brakujący patch (`file.patch === undefined`) dotyczy dziś wyłącznie zmian czysto binarnych, sekcji z samym `index` bez zmian treści/metadanych oraz plików nieobecnych w surowym diffie; puste (`""`) i białe patche nie powstają już z normalnego pobierania PR-a, lecz defensywny filtr `!file.patch?.trim()` w `getReviewWarnings` (`packages/reviewer/src/review-lifecycle.ts`) nadal je obsługuje dla utrwalonych zapisów w SQLite.

Dowody wykonania (jednorazowa próba na rzeczywistym silniku: `runReview`, `resumeReview`, SQLite, `pi-durable`, `git`, `fauxProvider` oraz pełne `pnpm check` — 47/47 testów):
- **Pełne wejście** (`app.txt` z diffem tekstowym + `deploy.sh` ze zmianą uprawnień `100755 -> 100644`): pierwszy zwrot i `resumeReview` po usunięciu snapshotu (`ENOENT`), zmianie PR-a i odcięciu dostępu do modelu zwróciły identyczny wynik (`warnings: []`, `findings: []`, `limitations: ""`); przyrost przy wznowieniu: `+0` wywołań modelu, `+0` żądań HTTP do GitHuba, `+0` odczytów poświadczeń.
- **Częściowe wejście z surowego diffu + odczyt pliku bez patcha** (`app.txt` + `deploy.sh` [mode] + `assets/logo.png` [binary] + `docs/omitted.md` [brak w diffie, odczytany ze snapshotu] + `noop.txt` [samo `index`]): pierwszy zwrot i `resumeReview` (po usunięciu snapshotu, zmianie PR-a i bez modelu) zwróciły identyczne `MISSING_PATCHES` (`2 of 5 files have reviewable changes` dla `assets/logo.png`, `docs/omitted.md`, `noop.txt`) oraz dopuszczone `findings: []` i `limitations: ""`; przyrost przy wznowieniu: `+0` modelu, `+0` GitHuba, `+0` poświadczeń.
- **Częściowe wejście + niepuste `limitations`**: pierwszy zwrot i `resumeReview` offline zachowały dosłowną treść `limitations` (wraz z białymi znakami i wieloma liniami) oraz `MISSING_PATCHES` (`1 of 2 files...`); przyrost przy wznowieniu: `+0` modelu, `+0` GitHuba.
- **Utrwalony `ReviewDoc` z `undefined`, `""` i `"  \n\t  "`**: `resumeReview` offline po usunięciu snapshotu i zmianie PR-a zwrócił `MISSING_PATCHES` (`1 of 4 files have reviewable changes` dla `missing.bin`, `empty.txt`, `whitespace.txt`) i zapisany raport; przyrost: `+0` modelu, `+0` GitHuba.
- **Brak deklaracji pokrycia i dodatkowego żądania**: `reviewReportSchema` zawiera wyłącznie `summary`, `findings`, `limitations` (`z.string()`), a `submit_review_report` kończy analizę przez `control: { terminate: true }`.
